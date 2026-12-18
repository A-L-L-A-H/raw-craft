//! The commands the desktop application exposes to its window.
//!
//! The nineteen commands of the harness were a list of names that nothing
//! could call: there was no application, there was no handler, and a caller
//! had nothing to reach. Every one of them is a command here, bound into
//! the application, so the window can call the same things the gateway
//! exposes.

// The command macro takes the state by value, because that is how the
// framework hands it over. The lint that asks for a reference does not
// apply to a command.
#![allow(clippy::needless_pass_by_value)]

use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::State;

use crate::agent_bridge::{DesktopAgentBridge, DesktopHarnessConfig};
use crate::outbox::{LocalFirstDb, LocalOutboxItem, OutboxError, WorkspaceScope};
use crate::DESKTOP_HARNESS_COMMANDS;

/// The state every command works with.
#[derive(Debug)]
pub struct DesktopState {
    /// The bridge to the gateway and the compute sidecar.
    pub bridge: DesktopAgentBridge,
    /// The local outbox the desktop keeps.
    pub outbox: Mutex<Option<LocalFirstDb>>,
}

impl DesktopState {
    /// The state a fresh application starts with.
    #[must_use]
    pub fn new(config: DesktopHarnessConfig) -> Self {
        Self {
            bridge: DesktopAgentBridge::new(config),
            outbox: Mutex::new(None),
        }
    }

    /// The local outbox, opened at the path the first time it is needed.
    fn with_outbox<T>(
        &self,
        path: &str,
        f: impl FnOnce(&LocalFirstDb) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut guard = self
            .outbox
            .lock()
            .map_err(|_| "the outbox lock was poisoned".to_string())?;
        if guard.is_none() {
            let db = LocalFirstDb::open(std::path::Path::new(path))
                .map_err(|e| format!("the outbox could not be opened: {e}"))?;
            *guard = Some(db);
        }
        let db = guard
            .as_ref()
            .ok_or_else(|| "the outbox is not open".to_string())?;
        f(db)
    }
}

/// The path the local outbox is kept at.
fn default_outbox_path() -> String {
    std::env::var("CRAFT_DESKTOP_DB").unwrap_or_else(|_| "craft-desktop.sqlite".to_string())
}

/// Reports what the runtime is and what it can do.
#[tauri::command]
#[must_use]
pub fn desktop_runtime_info(_state: State<'_, DesktopState>) -> Value {
    crate::desktop_runtime_info(
        "craft-desktop-local",
        u64::try_from(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_millis()),
        )
        .unwrap_or(0),
    )
}

/// The names of the commands the application exposes.
#[tauri::command]
#[must_use]
pub fn desktop_list_commands() -> Vec<String> {
    DESKTOP_HARNESS_COMMANDS
        .iter()
        .map(|c| (*c).to_string())
        .collect()
}

/// Puts a mutation in the outbox.
#[tauri::command]
pub fn outbox_enqueue_mutation(
    state: State<'_, DesktopState>,
    payload: Value,
) -> Result<Value, String> {
    let item: LocalOutboxItem = serde_json::from_value(payload)
        .map_err(|e| format!("the mutation is not a valid outbox item: {e}"))?;
    let path = default_outbox_path();
    state.with_outbox(&path, |db| {
        db.enqueue_mutation(&item).map_err(|e| match e {
            OutboxError::Conflict(reason) => format!("the mutation is a conflict: {reason}"),
            OutboxError::QueueFull(reason) => format!("the queue is full: {reason}"),
            OutboxError::InvalidMutation(reason) => {
                format!("the mutation is not a valid one: {reason}")
            }
            OutboxError::InvalidScope(reason) => format!("the scope is not a valid one: {reason}"),
            OutboxError::Database(err) => format!("the mutation could not be queued: {err}"),
        })?;
        Ok(json!({ "queued": true, "pending": db.pending_count().unwrap_or(0) }))
    })
}

/// The mutations that have not been sent yet.
///
/// The queue may be narrowed to one workspace, because the changes of a
/// workspace are the changes of that workspace — and the drain of one
/// workspace must not consume the queue of another.
#[tauri::command]
pub fn outbox_list_pending(
    state: State<'_, DesktopState>,
    limit: Option<i64>,
    workspace_id: Option<String>,
) -> Result<Value, String> {
    let path = default_outbox_path();
    state.with_outbox(&path, |db| {
        let items = db
            .list_pending(limit.unwrap_or(50), workspace_id.as_deref())
            .map_err(|e| format!("the outbox could not be read: {e}"))?;
        Ok(json!({ "items": items, "count": items.len() }))
    })
}

/// Marks mutations as sent.
///
/// The watermark belongs to the workspace of the changes, because the
/// changes of one workspace are the changes of that workspace.
///
/// The scope of the marking is named — so the changes of another
/// workspace are never marked by accident. "Every workspace" is a scope
/// of its own, and it is said out loud: a call that names no workspace
/// and does not ask for every one of them is refused.
#[tauri::command]
pub fn outbox_mark_synced(
    state: State<'_, DesktopState>,
    item_ids: Vec<String>,
    cursor_hlc: Option<String>,
    workspace_id: Option<String>,
    every_workspace: Option<bool>,
) -> Result<Value, String> {
    let path = default_outbox_path();
    state.with_outbox(&path, |db| {
        // The scope of the marking.
        //
        // It used to be the workspace of the caller — and the marking
        // itself carried no workspace in it, so marking a change of one
        // workspace marked the change of another one, and it was gone
        // from the durable queue without ever having been sent.
        //
        // So the scope is asked for out loud: a call that names no
        // workspace and does not ask for every one of them is refused,
        // and it never means "every workspace" by accident.
        let every = every_workspace.unwrap_or(false);
        let scope = if every {
            WorkspaceScope::All
        } else if let Some(workspace) = workspace_id.as_deref() {
            WorkspaceScope::One(workspace)
        } else {
            return Err(
                "the scope of the marking has to be named: the workspace of the changes, or every workspace"
                    .to_string(),
            );
        };
        let marked = db
            .mark_synced(&item_ids, cursor_hlc.as_deref().unwrap_or_default(), scope)
            .map_err(|e| format!("the mutations could not be marked: {e}"))?;
        Ok(json!({ "marked": marked, "pending": db.pending_count().unwrap_or(0) }))
    })
}

/// Reads the status of the agent.
#[tauri::command]
pub async fn forge_fetch_agent_status(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .fetch_agent_status()
        .await
        .map_err(|e| format!("the agent status could not be read: {e}"))
}

/// Signs the desktop in with the authorization code flow and PKCE S256.
///
/// The desktop used to send nothing that named it — so every route of
/// the workspace it asked for was refused, and the panel of the desktop
/// showed the refusal of every request it made.
#[tauri::command]
pub async fn forge_sign_in(
    state: State<'_, DesktopState>,
    demo_user_id: Option<String>,
) -> Result<Value, String> {
    let user = demo_user_id.unwrap_or_else(|| "usr-mina".to_string());
    let token = state
        .bridge
        .sign_in_with_pkce(&user)
        .await
        .map_err(|e| format!("the sign-in failed: {e}"))?;
    Ok(json!({
        "signedIn": true,
        "userId": user,
        "tokenPresent": !token.is_empty(),
    }))
}

/// Starts a pipeline.
#[tauri::command]
pub async fn forge_dispatch_pipeline(
    state: State<'_, DesktopState>,
    goal: String,
    task_id: Option<String>,
) -> Result<Value, String> {
    state
        .bridge
        .dispatch_pipeline(&goal, task_id.as_deref())
        .await
        .map_err(|e| format!("the pipeline could not be started: {e}"))
}

/// Resumes a pipeline.
#[tauri::command]
pub async fn forge_resume_pipeline(
    state: State<'_, DesktopState>,
    pipeline_id: String,
) -> Result<Value, String> {
    state
        .bridge
        .resume_pipeline(&pipeline_id)
        .await
        .map_err(|e| format!("the pipeline could not be resumed: {e}"))
}

/// Runs the doctor.
#[tauri::command]
pub async fn forge_run_doctor(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .fetch_doctor_report()
        .await
        .map_err(|e| format!("the doctor could not be run: {e}"))
}

/// Lists the patch batches.
#[tauri::command]
pub async fn forge_list_patch_batches(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .list_patch_batches()
        .await
        .map_err(|e| format!("the batches could not be read: {e}"))
}

/// Stages a patch batch.
#[tauri::command]
pub async fn forge_stage_patch_batch(
    state: State<'_, DesktopState>,
    payload: Value,
) -> Result<Value, String> {
    state
        .bridge
        .stage_patch_batch(&payload)
        .await
        .map_err(|e| format!("the batch could not be staged: {e}"))
}

/// Approves a patch batch.
#[tauri::command]
pub async fn forge_approve_patch_batch(
    state: State<'_, DesktopState>,
    batch_id: String,
) -> Result<Value, String> {
    state
        .bridge
        .approve_patch_batch(&batch_id)
        .await
        .map_err(|e| format!("the batch could not be approved: {e}"))
}

/// Rejects a patch batch.
#[tauri::command]
pub async fn forge_reject_patch_batch(
    state: State<'_, DesktopState>,
    batch_id: String,
) -> Result<Value, String> {
    state
        .bridge
        .reject_patch_batch(&batch_id)
        .await
        .map_err(|e| format!("the batch could not be rejected: {e}"))
}

/// Rolls a patch batch back.
#[tauri::command]
pub async fn forge_rollback_patch_batch(
    state: State<'_, DesktopState>,
    batch_id: String,
    reason: Option<String>,
) -> Result<Value, String> {
    state
        .bridge
        .rollback_patch_batch(&batch_id, reason.as_deref().unwrap_or_default())
        .await
        .map_err(|e| format!("the batch could not be rolled back: {e}"))
}

/// Lists the cartridge catalogue.
#[tauri::command]
pub async fn forge_list_cartridge_catalog(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .list_cartridge_catalog()
        .await
        .map_err(|e| format!("the catalogue could not be read: {e}"))
}

/// Installs a starter cartridge.
#[tauri::command]
pub async fn forge_install_starter_cartridge(
    state: State<'_, DesktopState>,
    pack_id: String,
) -> Result<Value, String> {
    state
        .bridge
        .install_starter_cartridge(&pack_id)
        .await
        .map_err(|e| format!("the cartridge could not be installed: {e}"))
}

/// Exports a cartridge pack.
#[tauri::command]
pub async fn forge_export_cartridge_pack(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .export_cartridge_pack()
        .await
        .map_err(|e| format!("the pack could not be exported: {e}"))
}

/// Imports a cartridge pack.
#[tauri::command]
pub async fn forge_import_cartridge_pack(
    state: State<'_, DesktopState>,
    pack: Value,
) -> Result<Value, String> {
    state
        .bridge
        .import_cartridge_pack(&pack)
        .await
        .map_err(|e| format!("the pack could not be imported: {e}"))
}

/// Asks the compute sidecar whether it is there.
#[tauri::command]
pub async fn compute_probe_sidecar(state: State<'_, DesktopState>) -> Result<Value, String> {
    state
        .bridge
        .probe_rust_compute()
        .await
        .map_err(|e| format!("the compute sidecar could not be reached: {e}"))
}
