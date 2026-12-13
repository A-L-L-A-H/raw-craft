use axum::{
    extract::Json,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Router,
};
use craft_audit::{compute_audit_hash, sign_webhook_payload, AuditHashInput};

/// What the sidecar needs to sign a webhook payload.
#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WebhookSignRequest {
    secret: String,
    timestamp: String,
    raw_body: String,
}
use craft_contracts::load_schema_version;
use craft_graph::{analyze_constellation, GraphEdgeInput};
use craft_ledger::{reconcile_double_entry, LedgerEntryInput};
use craft_rbac::{evaluate_access, AccessMode};
use craft_sync_core::{resolve_sync_conflict, SyncMergeInput};
use craft_workflow::build_workflow_plan;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::net::SocketAddr;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RbacEvalRequest {
    role: String,
    world_slug: String,
    mode: AccessMode,
}

#[derive(Debug, Deserialize)]
struct ReconcileRequest {
    entries: Vec<LedgerEntryInput>,
}

#[derive(Debug, Deserialize)]
struct WorkflowPlanRequest {
    code: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphAnalyzeRequest {
    edges: Vec<GraphEdgeInput>,
    #[serde(default)]
    queue_depths: HashMap<String, usize>,
}

async fn health(headers: HeaderMap) -> Json<Value> {
    let checksum =
        load_schema_version().map_or_else(|_| "unknown".to_string(), |s| s.master_checksum);
    let caller_checksum = headers
        .get("x-craft-contract-checksum")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let checksum_aligned = caller_checksum.as_deref().is_none_or(|c| c == checksum);

    Json(json!({
        "status": "ok",
        "engine": "craft-compute-rust",
        "contractChecksum": checksum,
        "checksumAligned": checksum_aligned,
        "capabilities": [
            "/compute/health",
            "/compute/rbac/evaluate",
            "/compute/ledger/reconcile",
            "/compute/workflow/plan",
            "/compute/graph/analyze",
            "/compute/audit/hash",
            "/compute/webhook/sign",
            "/compute/sync/merge"
        ]
    }))
}

async fn rbac_eval(Json(req): Json<RbacEvalRequest>) -> Json<Value> {
    Json(json!(evaluate_access(&req.role, &req.world_slug, req.mode)))
}

async fn ledger_reconcile(Json(req): Json<ReconcileRequest>) -> Json<Value> {
    Json(json!(reconcile_double_entry(&req.entries)))
}

async fn workflow_plan(Json(req): Json<WorkflowPlanRequest>) -> Result<Json<Value>, StatusCode> {
    build_workflow_plan(&req.code)
        .map(|plan| Json(json!(plan)))
        .ok_or(StatusCode::NOT_FOUND)
}

async fn graph_analyze(Json(req): Json<GraphAnalyzeRequest>) -> Json<Value> {
    Json(json!({ "scores": analyze_constellation(&req.edges, &req.queue_depths) }))
}

async fn audit_hash(Json(req): Json<AuditHashInput>) -> Json<Value> {
    Json(json!(compute_audit_hash(&req)))
}

/// Signs a webhook payload the way the edge worker signs one.
///
/// The signing lived in the audit crate and nothing called it, so the edge
/// worker carried its own implementation of the same thing. The sidecar
/// signs now, and the two sides are held to the same expected value.
async fn webhook_sign(Json(req): Json<WebhookSignRequest>) -> Json<Value> {
    match sign_webhook_payload(&req.secret, &req.timestamp, &req.raw_body) {
        Some(signature) => Json(json!({ "signature": signature })),
        None => Json(json!({ "error": "The payload could not be signed." })),
    }
}

async fn sync_merge(Json(req): Json<SyncMergeInput>) -> Json<Value> {
    Json(json!(resolve_sync_conflict(&req)))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().with_target(false).init();

    let app = Router::new()
        .route("/compute/health", get(health))
        .route("/compute/rbac/evaluate", post(rbac_eval))
        .route("/compute/ledger/reconcile", post(ledger_reconcile))
        .route("/compute/workflow/plan", post(workflow_plan))
        .route("/compute/graph/analyze", post(graph_analyze))
        .route("/compute/audit/hash", post(audit_hash))
        .route("/compute/webhook/sign", post(webhook_sign))
        .route("/compute/sync/merge", post(sync_merge));

    let port: u16 = std::env::var("RUST_COMPUTE_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(4000);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("craft-compute-rust listening on http://{addr}");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
