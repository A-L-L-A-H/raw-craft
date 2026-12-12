//! 99-Node Living Constellation bottleneck & degree-centrality scoring engine.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::hash::BuildHasher;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphEdgeInput {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldBottleneckScore {
    pub world_slug: String,
    pub degree: usize,
    pub queue_depth: usize,
    pub risk_score: f64,
}

#[must_use]
pub fn analyze_constellation<S: BuildHasher>(
    edges: &[GraphEdgeInput],
    queue_depths: &HashMap<String, usize, S>,
) -> Vec<WorldBottleneckScore> {
    let mut degrees: HashMap<&str, usize> = HashMap::new();
    for edge in edges {
        *degrees.entry(edge.from.as_str()).or_insert(0) += 1;
        *degrees.entry(edge.to.as_str()).or_insert(0) += 1;
    }

    let mut scores: Vec<WorldBottleneckScore> = degrees
        .into_iter()
        .map(|(slug, degree)| {
            let queue_depth = queue_depths.get(slug).copied().unwrap_or(0);
            let risk_score = f64::from(u32::try_from(degree).unwrap_or(u32::MAX)) * 1.25
                + f64::from(u32::try_from(queue_depth).unwrap_or(u32::MAX)) * 3.5;
            WorldBottleneckScore {
                world_slug: slug.to_string(),
                degree,
                queue_depth,
                risk_score,
            }
        })
        .collect();

    scores.sort_by(|a, b| b.risk_score.total_cmp(&a.risk_score));
    scores
}
