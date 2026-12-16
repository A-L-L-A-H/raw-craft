//! CRAFT Local-First Desktop Harness Core (Tauri v2 + SQLite Outbox + HLC + Forge Loom Bridge).

pub mod agent_bridge;
pub mod auth;
pub mod commands;
pub mod outbox;

use craft_contracts::load_schema_version;
use serde_json::json;

pub use agent_bridge::{DesktopAgentBridge, DesktopHarnessConfig};
pub use commands::DesktopState;
pub use outbox::{LocalFirstDb, LocalOutboxItem, OutboxStats};

/// The commands the desktop application exposes to its window.
///
/// The names are the contract with the gateway, and every one of them is a
/// command that the application binds, so the list and the handler cannot
/// drift apart.
pub const DESKTOP_HARNESS_COMMANDS: &[&str] = &[
    "desktop_runtime_info",
    "outbox_enqueue_mutation",
    "outbox_list_pending",
    "outbox_mark_synced",
    "forge_fetch_agent_status",
    "forge_sign_in",
    "forge_dispatch_pipeline",
    "forge_resume_pipeline",
    "forge_run_doctor",
    "forge_list_patch_batches",
    "forge_stage_patch_batch",
    "forge_approve_patch_batch",
    "forge_reject_patch_batch",
    "forge_rollback_patch_batch",
    "forge_list_cartridge_catalog",
    "forge_install_starter_cartridge",
    "forge_export_cartridge_pack",
    "forge_import_cartridge_pack",
    "compute_probe_sidecar",
];

#[must_use]
pub fn desktop_runtime_info(device_id: &str, epoch_ms: u64) -> serde_json::Value {
    let checksum =
        load_schema_version().map_or_else(|_| "unknown".to_string(), |v| v.master_checksum);
    let sample_hlc = LocalFirstDb::next_hlc(device_id, epoch_ms, 0);
    let defaults = DesktopHarnessConfig::default();

    json!({
        "runtime": "craft-tauri-v2-local-first",
        "contractChecksum": checksum,
        "sampleHlc": sample_hlc,
        "gatewayBaseUrl": defaults.gateway_base_url,
        "rustComputeUrl": defaults.rust_compute_url,
        "commands": DESKTOP_HARNESS_COMMANDS,
        "surfaces": ["web-workbench", "rust-ratatui-tui", "tauri-desktop"],
    })
}

/// Starts the desktop application.
///
/// The application binds every command of the harness, so the window can
/// reach the gateway, the compute sidecar and the local outbox through the
/// same names the gateway exposes.
pub fn run() {
    let state = DesktopState::new(DesktopHarnessConfig::default());

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::desktop_runtime_info,
            commands::desktop_list_commands,
            commands::outbox_enqueue_mutation,
            commands::outbox_list_pending,
            commands::outbox_mark_synced,
            commands::forge_fetch_agent_status,
            commands::forge_sign_in,
            commands::forge_dispatch_pipeline,
            commands::forge_resume_pipeline,
            commands::forge_run_doctor,
            commands::forge_list_patch_batches,
            commands::forge_stage_patch_batch,
            commands::forge_approve_patch_batch,
            commands::forge_reject_patch_batch,
            commands::forge_rollback_patch_batch,
            commands::forge_list_cartridge_catalog,
            commands::forge_install_starter_cartridge,
            commands::forge_export_cartridge_pack,
            commands::forge_import_cartridge_pack,
            commands::compute_probe_sidecar,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            eprintln!("the desktop application could not be started: {err}");
        });
}
