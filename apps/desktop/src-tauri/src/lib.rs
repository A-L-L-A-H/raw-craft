//! CRAFT Local-First Desktop Harness Core (Tauri v2 + SQLite Outbox + HLC + Forge Loom Bridge).

pub mod agent_bridge;
pub mod outbox;

use craft_contracts::load_schema_version;
use serde_json::json;

pub use agent_bridge::{DesktopAgentBridge, DesktopHarnessConfig};
pub use outbox::{LocalFirstDb, LocalOutboxItem, OutboxStats};

pub const DESKTOP_HARNESS_COMMANDS: &[&str] = &[
    "desktop_runtime_info",
    "outbox_enqueue_mutation",
    "outbox_list_pending",
    "outbox_mark_synced",
    "forge_fetch_agent_status",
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

pub fn desktop_runtime_info(device_id: &str, epoch_ms: u64) -> serde_json::Value {
    let checksum = load_schema_version()
        .map(|v| v.master_checksum)
        .unwrap_or_else(|_| "unknown".to_string());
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
