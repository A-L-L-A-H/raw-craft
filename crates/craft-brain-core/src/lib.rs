//! Fast Rust reader & query engine for CRAFT Internal Brain
//! (`brain/index.json` & `brain/graph.json`).
//!
//! The crate reads the same documents the TypeScript engine writes, so the
//! two sides see the same tasks, the same decisions and the same graph. The
//! record of a task carries every field the TypeScript side carries, so a
//! task that is read here is not a summary of the task that is read there.

#![cfg_attr(
    test,
    allow(
        clippy::unwrap_used,
        clippy::expect_used,
        clippy::panic,
        clippy::assert_is_empty
    )
)]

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

/// The states a task can be in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BrainTaskStatus {
    Backlog,
    Ready,
    InProgress,
    Review,
    Blocked,
    Done,
}

impl BrainTaskStatus {
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Backlog => "backlog",
            Self::Ready => "ready",
            Self::InProgress => "in_progress",
            Self::Review => "review",
            Self::Blocked => "blocked",
            Self::Done => "done",
        }
    }
}

impl std::fmt::Display for BrainTaskStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

/// How urgent a task is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BrainTaskPriority {
    P0,
    P1,
    P2,
    P3,
}

impl BrainTaskPriority {
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::P0 => "P0",
            Self::P1 => "P1",
            Self::P2 => "P2",
            Self::P3 => "P3",
        }
    }
}

impl std::fmt::Display for BrainTaskPriority {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

/// One task of the internal brain.
///
/// Every field the TypeScript engine writes is here, so a task read on this
/// side is the whole task rather than a part of it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainTaskRecord {
    pub id: String,
    pub title: String,
    pub status: BrainTaskStatus,
    pub priority: BrainTaskPriority,
    /// The epic the task belongs to, when it belongs to one.
    #[serde(default)]
    pub epic_id: Option<String>,
    pub domain: String,
    pub world_slug: String,
    pub owner: String,
    #[serde(default)]
    pub depends_on: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    /// The files the task touches, in the order they were recorded.
    #[serde(default)]
    pub files_touched: Vec<String>,
    pub hlc: String,
    pub updated_at: String,
    /// Where the task lives inside the brain directory.
    #[serde(default)]
    pub file_path: String,
    /// The first lines of the task, so a search can reach the body.
    #[serde(default)]
    pub body_summary: String,
    pub content_hash: String,
}

/// A decision that was recorded.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainDecisionRecord {
    pub id: String,
    pub title: String,
    pub status: String,
    pub date: String,
    #[serde(default)]
    pub file_path: String,
    #[serde(default)]
    pub content_hash: String,
}

/// A pack of context the brain keeps.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainContextPackRecord {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub file_path: String,
    #[serde(default)]
    pub content_hash: String,
}

/// The counts of the index.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainIndexStats {
    pub total_tasks: usize,
    #[serde(default)]
    pub by_status: std::collections::BTreeMap<String, usize>,
    #[serde(default)]
    pub by_domain: std::collections::BTreeMap<String, usize>,
    #[serde(default)]
    pub decisions_count: usize,
    #[serde(default)]
    pub context_packs_count: usize,
}

/// The compiled index of the brain.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainIndexDocument {
    pub version: String,
    #[serde(default)]
    pub generated_at: String,
    pub checksum: String,
    #[serde(default)]
    pub stats: BrainIndexStats,
    pub tasks: Vec<BrainTaskRecord>,
    #[serde(default)]
    pub decisions: Vec<BrainDecisionRecord>,
    #[serde(default)]
    pub context_packs: Vec<BrainContextPackRecord>,
}

/// One node of the compiled task graph.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainGraphNode {
    pub id: String,
    pub title: String,
    pub status: BrainTaskStatus,
    pub priority: BrainTaskPriority,
    pub domain: String,
}

/// One edge of the compiled task graph.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrainGraphEdge {
    pub from: String,
    pub to: String,
    pub kind: String,
}

/// The compiled task graph.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainGraphDocument {
    pub version: String,
    #[serde(default)]
    pub nodes: Vec<BrainGraphNode>,
    #[serde(default)]
    pub edges: Vec<BrainGraphEdge>,
    #[serde(default)]
    pub cycles: Vec<Vec<String>>,
    #[serde(default)]
    pub ready_queue: Vec<String>,
}

/// Reads the compiled index of the brain.
pub fn load_brain_index(brain_dir: &Path) -> Result<BrainIndexDocument, BrainError> {
    let raw = fs::read_to_string(brain_dir.join("index.json"))?;
    Ok(serde_json::from_str(&raw)?)
}

/// Reads the compiled task graph.
pub fn load_brain_graph(brain_dir: &Path) -> Result<BrainGraphDocument, BrainError> {
    let raw = fs::read_to_string(brain_dir.join("graph.json"))?;
    Ok(serde_json::from_str(&raw)?)
}

/// The tasks whose text matches the query.
///
/// The search reaches the same fields the TypeScript side reaches, so a
/// query that finds a task there finds it here as well.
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
                || t.status.as_str().contains(&q)
                || t.tags.iter().any(|tag| tag.to_lowercase().contains(&q))
                || t.body_summary.to_lowercase().contains(&q)
        })
        .collect()
}

/// The tasks that match every part of the query.
#[derive(Debug, Clone, Default)]
pub struct BrainTaskQuery {
    pub text: Option<String>,
    pub status: Option<String>,
    pub domain: Option<String>,
    pub world_slug: Option<String>,
}

/// The tasks that match the query, the same way the TypeScript side matches
/// them.
#[must_use]
pub fn search_brain_tasks<'a>(
    index: &'a BrainIndexDocument,
    query: &BrainTaskQuery,
) -> Vec<&'a BrainTaskRecord> {
    let q = query
        .text
        .as_deref()
        .unwrap_or_default()
        .trim()
        .to_lowercase();
    index
        .tasks
        .iter()
        .filter(|t| {
            if let Some(status) = &query.status {
                if t.status.as_str() != status {
                    return false;
                }
            }
            if let Some(domain) = &query.domain {
                if &t.domain != domain {
                    return false;
                }
            }
            if let Some(world_slug) = &query.world_slug {
                if &t.world_slug != world_slug {
                    return false;
                }
            }
            if q.is_empty() {
                return true;
            }
            t.id.to_lowercase().contains(&q)
                || t.title.to_lowercase().contains(&q)
                || t.domain.to_lowercase().contains(&q)
                || t.world_slug.to_lowercase().contains(&q)
                || t.tags.iter().any(|tag| tag.to_lowercase().contains(&q))
                || t.body_summary.to_lowercase().contains(&q)
        })
        .collect()
}

/// The tasks that are ready to be worked on, in the order of the queue.
#[must_use]
pub fn ready_queue_tasks<'a>(
    index: &'a BrainIndexDocument,
    graph: &BrainGraphDocument,
) -> Vec<&'a BrainTaskRecord> {
    graph
        .ready_queue
        .iter()
        .filter_map(|id| index.tasks.iter().find(|t| &t.id == id))
        .collect()
}

/// The cycles of the task graph.
#[must_use]
pub fn graph_cycles(graph: &BrainGraphDocument) -> &[Vec<String>] {
    &graph.cycles
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn repo_brain_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("brain")
    }

    #[test]
    fn reads_the_compiled_index_of_the_repository() {
        let dir = repo_brain_dir();
        let index = load_brain_index(&dir).expect("the brain index is readable");
        assert!(!index.tasks.is_empty(), "the brain holds tasks");
        assert_eq!(index.stats.total_tasks, index.tasks.len());
        assert_eq!(index.stats.decisions_count, index.decisions.len());
        assert_eq!(index.stats.context_packs_count, index.context_packs.len());
    }

    #[test]
    fn reads_the_compiled_graph_of_the_repository() {
        let dir = repo_brain_dir();
        let graph = load_brain_graph(&dir).expect("the brain graph is readable");
        assert!(!graph.nodes.is_empty(), "the graph holds nodes");
        assert!(!graph.edges.is_empty(), "the graph holds edges");
    }

    #[test]
    fn a_task_carries_every_field_of_the_compiled_index() {
        let dir = repo_brain_dir();
        let index = load_brain_index(&dir).expect("the brain index is readable");
        let task = index.tasks.first().expect("the brain holds a task");

        // The fields that were missing when the record carried only a part of
        // the task.
        assert_ne!(task.id, "");
        assert_ne!(task.title, "");
        assert_ne!(task.domain, "");
        assert_ne!(task.world_slug, "");
        assert_ne!(task.owner, "");
        assert_ne!(task.hlc, "");
        assert_ne!(task.updated_at, "");
        assert_ne!(task.content_hash, "");
        assert_ne!(task.file_path, "", "the task names the file it lives in");
        assert_ne!(
            task.body_summary, "",
            "the task carries the summary of its body"
        );
    }

    #[test]
    fn the_search_reaches_the_tags_and_the_body() {
        let dir = repo_brain_dir();
        let index = load_brain_index(&dir).expect("the brain index is readable");

        // A tag of a task is a way into that task.
        let tagged = index
            .tasks
            .iter()
            .find(|t| !t.tags.is_empty())
            .expect("a task holds tags");
        let tag = tagged.tags[0].clone();
        let found = filter_tasks(&index, &tag);
        assert!(
            found.iter().any(|t| t.id == tagged.id),
            "a search by tag finds the task that carries it"
        );

        // So is a phrase of the body.
        let summarised = index
            .tasks
            .iter()
            .find(|t| t.body_summary.len() > 20)
            .expect("a task carries a body summary");
        let phrase = summarised.body_summary[..20].to_lowercase();
        let found = filter_tasks(&index, &phrase);
        assert!(
            found.iter().any(|t| t.id == summarised.id),
            "a search by body finds the task that carries it"
        );
    }

    #[test]
    fn the_graph_and_the_index_agree_on_the_tasks() {
        let dir = repo_brain_dir();
        let index = load_brain_index(&dir).expect("the brain index is readable");
        let graph = load_brain_graph(&dir).expect("the brain graph is readable");

        assert_eq!(
            graph.nodes.len(),
            index.tasks.len(),
            "the graph holds a node for every task"
        );

        // Every edge points at tasks that exist.
        for edge in &graph.edges {
            assert!(
                index.tasks.iter().any(|t| t.id == edge.from),
                "the edge starts at a task that exists"
            );
            assert!(
                index.tasks.iter().any(|t| t.id == edge.to),
                "the edge ends at a task that exists"
            );
        }

        // The ready queue names tasks that exist.
        let ready = ready_queue_tasks(&index, &graph);
        assert_eq!(ready.len(), graph.ready_queue.len());
    }

    #[test]
    fn the_query_narrows_the_tasks_the_same_way() {
        let dir = repo_brain_dir();
        let index = load_brain_index(&dir).expect("the brain index is readable");

        let domain = index
            .tasks
            .iter()
            .find(|t| !t.domain.is_empty())
            .expect("a task has a domain")
            .domain
            .clone();

        let found = search_brain_tasks(
            &index,
            &BrainTaskQuery {
                domain: Some(domain.clone()),
                ..BrainTaskQuery::default()
            },
        );
        assert!(!found.is_empty());
        assert!(found.iter().all(|t| t.domain == domain));

        let by_status = search_brain_tasks(
            &index,
            &BrainTaskQuery {
                status: Some("done".to_string()),
                ..BrainTaskQuery::default()
            },
        );
        assert!(
            by_status.iter().all(|t| t.status == BrainTaskStatus::Done),
            "the status filter keeps the tasks of that status"
        );
    }
}
