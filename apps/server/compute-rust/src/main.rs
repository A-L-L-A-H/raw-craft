use axum::{
    extract::{Json, Request},
    http::{HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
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
use craft_ledger::{reconcile_double_entry_checked, LedgerEntryInput};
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
    // A ledger whose total is out of range is refused — and the refusal is
    // carried in the answer, so the caller is told that the ledger was not
    // reconciled instead of being handed a number that is wrong.
    //
    // The totals used to be saturated, and the saturation hid the
    // difference — so the verdict of the ledger depended on whether this
    // sidecar happened to be running.
    match reconcile_double_entry_checked(&req.entries) {
        Ok(result) => Json(json!(result)),
        Err(err) => Json(json!({
            "engine": "rust-compute",
            "balanced": false,
            "totalDebitCents": "",
            "totalCreditCents": "",
            "varianceCents": "",
            "entryCount": req.entries.len(),
            "checksum": "",
            "refused": err.to_string(),
        })),
    }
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

/// The token of the service, when the environment names one.
///
/// The sidecar is a service of the workspace, so the plane that talks to
/// it proves who it is with a token that the two share.
fn service_token() -> Option<String> {
    std::env::var("CRAFT_RUST_ENGINE_TOKEN")
        .ok()
        .map(|token| token.trim().to_string())
        .filter(|token| !token.is_empty())
}

/// Refuses a caller that does not carry the token of the service.
///
/// The comparison is a constant time one, so a wrong token cannot be
/// found by timing the answer.
async fn require_service_token(headers: HeaderMap, request: Request, next: Next) -> Response {
    let Some(expected) = service_token() else {
        // The token is not named, so the sidecar is open. A deployment
        // that names it closes the sidecar.
        return next.run(request).await;
    };

    let presented = headers
        .get("authorization")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(|token| token.trim().to_string())
        .unwrap_or_default();

    if presented.is_empty() || !constant_time_eq(presented.as_bytes(), expected.as_bytes()) {
        return (
            StatusCode::UNAUTHORIZED,
            axum::Json(json!({
                "error": "The token of the service is required.",
            })),
        )
            .into_response();
    }

    next.run(request).await
}

/// Whether two texts are the same, without telling by the time.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut difference = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        difference |= x ^ y;
    }
    difference == 0
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().with_target(false).init();

    // The health is open: it says whether the sidecar is there, and
    // nothing else. It names no secret and changes nothing.
    //
    // Every other route asks for the token of the service. The sidecar
    // signs a payload and reads the access of a world, and it was open to
    // anybody who could reach it — so anybody could have it sign a payload
    // of their own.
    let guarded = middleware::from_fn(require_service_token);

    let app = Router::new()
        .route("/compute/health", get(health))
        .route(
            "/compute/rbac/evaluate",
            post(rbac_eval).layer(guarded.clone()),
        )
        .route(
            "/compute/ledger/reconcile",
            post(ledger_reconcile).layer(guarded.clone()),
        )
        .route(
            "/compute/workflow/plan",
            post(workflow_plan).layer(guarded.clone()),
        )
        .route(
            "/compute/graph/analyze",
            post(graph_analyze).layer(guarded.clone()),
        )
        .route(
            "/compute/audit/hash",
            post(audit_hash).layer(guarded.clone()),
        )
        .route(
            "/compute/webhook/sign",
            post(webhook_sign).layer(guarded.clone()),
        )
        .route("/compute/sync/merge", post(sync_merge).layer(guarded));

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
