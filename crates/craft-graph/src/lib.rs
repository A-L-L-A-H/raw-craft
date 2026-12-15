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
            // The depth is taken as it is. It used to be narrowed to
            // thirty-two bits, so a depth beyond that was read as the
            // largest depth there is — and the score of the world was
            // different from the one the TypeScript engine gave.
            #[allow(clippy::cast_precision_loss)]
            let risk_score = degree as f64 * 1.25 + queue_depth as f64 * 3.5;
            WorldBottleneckScore {
                world_slug: slug.to_string(),
                degree,
                queue_depth,
                risk_score,
            }
        })
        .collect();

    // The scores are ordered by the risk and then by the name of the
    // world.
    //
    // The map of the degrees is not ordered, and the sort had no second
    // rule — so the same graph came back in a different order on every
    // call, and the client could not tell which world was the greatest
    // bottleneck.
    scores.sort_by(|a, b| {
        b.risk_score
            .total_cmp(&a.risk_score)
            .then_with(|| a.world_slug.cmp(&b.world_slug))
    });
    scores
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    fn edge(from: &str, to: &str) -> GraphEdgeInput {
        GraphEdgeInput {
            from: from.to_string(),
            to: to.to_string(),
        }
    }

    /// The same graph comes back in the same order every time.
    ///
    /// The map of the degrees is not ordered, and the sort had no second
    /// rule — so the same graph came back in a different order on every
    /// call, and the client could not tell which world was the greatest
    /// bottleneck.
    #[test]
    fn the_order_of_the_scores_is_the_same_every_time() {
        let edges = vec![edge("zzz", "yyy"), edge("aaa", "mmm"), edge("mmm", "aaa")];
        let depths: HashMap<String, usize> = HashMap::new();

        let first = analyze_constellation(&edges, &depths);
        for _ in 0..10 {
            let again = analyze_constellation(&edges, &depths);
            let names: Vec<&str> = first.iter().map(|s| s.world_slug.as_str()).collect();
            let again_names: Vec<&str> = again.iter().map(|s| s.world_slug.as_str()).collect();
            assert_eq!(names, again_names, "the order is the same every time");
        }
    }

    /// Two worlds of the same risk are ordered by their name.
    #[test]
    fn two_worlds_of_the_same_risk_are_ordered_by_their_name() {
        let edges = vec![edge("zzz", "yyy"), edge("aaa", "mmm")];
        let depths: HashMap<String, usize> = HashMap::new();

        let scores = analyze_constellation(&edges, &depths);
        let names: Vec<&str> = scores.iter().map(|s| s.world_slug.as_str()).collect();
        let mut sorted = names.clone();
        sorted.sort_unstable();
        assert_eq!(
            names, sorted,
            "the worlds of the same risk are ordered by name"
        );
    }

    /// A depth beyond thirty-two bits is taken as it is.
    ///
    /// It used to be narrowed, so a depth beyond that was read as the
    /// largest depth there is — and the score was different from the one
    /// the TypeScript engine gave.
    #[test]
    fn a_depth_beyond_thirty_two_bits_is_taken_as_it_is() {
        let edges = vec![edge("x", "y")];
        let depths: HashMap<String, usize> = HashMap::from([("x".to_string(), 5_000_000_000usize)]);

        let scores = analyze_constellation(&edges, &depths);
        let score = scores
            .iter()
            .find(|s| s.world_slug == "x")
            .expect("the world is scored");
        assert_eq!(
            score.queue_depth, 5_000_000_000,
            "the depth is as it was given"
        );
        assert!(
            (score.risk_score - (1.25f64 + 5_000_000_000.0 * 3.5)).abs() < 1e-6,
            "the score is the one the depth gives"
        );
    }

    /// A graph with nothing in it is nothing.
    #[test]
    fn an_empty_graph_scores_nothing() {
        let depths: HashMap<String, usize> = HashMap::new();
        assert!(analyze_constellation(&[], &depths).is_empty());
    }
}
