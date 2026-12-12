//! DAG Workflow A-J planner & cross-world cascade validator backed by `contracts/workflows-a-j.json`.

use craft_contracts::load_workflows_contract;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowPlanResponse {
    pub code: String,
    pub name: String,
    pub acyclic: bool,
    pub steps: Vec<String>,
}

#[must_use]
pub fn build_workflow_plan(code: &str) -> Option<WorkflowPlanResponse> {
    let contract = load_workflows_contract().ok()?;
    let chain = contract
        .workflows
        .into_iter()
        .find(|wf| wf.code.eq_ignore_ascii_case(code))?;
    let step_slugs: Vec<String> = chain.steps.into_iter().map(|s| s.world_slug).collect();
    let mut seen = HashSet::new();
    let acyclic = step_slugs.iter().all(|s| seen.insert(s.as_str()));
    Some(WorkflowPlanResponse {
        code: chain.code,
        name: chain.name,
        acyclic,
        steps: step_slugs,
    })
}
