//! Fast Rust reader & query engine for CRAFT Internal Brain (`brain/index.json` & `brain/graph.json`).

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum BrainError {
    #[error("failed reading brain index: {0}")]
    Io(#[from] std::io::Error),
    #[error("failed parsing brain index json: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainTaskRecord {
    pub id: String,
    pub title: String,
    pub status: String,
    pub priority: String,
    pub domain: String,
    pub world_slug: String,
    pub owner: String,
    pub depends_on: Vec<String>,
    pub tags: Vec<String>,
    pub hlc: String,
    pub updated_at: String,
    pub content_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainIndexDocument {
    pub version: String,
    pub checksum: String,
    pub tasks: Vec<BrainTaskRecord>,
}

pub fn load_brain_index(brain_dir: &Path) -> Result<BrainIndexDocument, BrainError> {
    let raw = fs::read_to_string(brain_dir.join("index.json"))?;
    Ok(serde_json::from_str(&raw)?)
}

#[must_use]
pub fn filter_tasks<'a>(index: &'a BrainIndexDocument, query: &str) -> Vec<&'a BrainTaskRecord> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return index.tasks.iter().collect();
    }
    index
        .tasks
        .iter()
        .filter(|t| {
            t.id.to_lowercase().contains(&q)
                || t.title.to_lowercase().contains(&q)
                || t.domain.to_lowercase().contains(&q)
                || t.world_slug.to_lowercase().contains(&q)
                || t.status.to_lowercase().contains(&q)
        })
        .collect()
}
