//! Local Forge Loom + Control Plane HTTP bridge shared by Desktop Tauri v2,
//! Rust Ratatui TUI v2, and Web Workbench over localhost:3000.

use craft_contracts::load_schema_version;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopHarnessConfig {
    pub gateway_base_url: String,
    pub rust_compute_url: String,
    pub device_id: String,
}

impl Default for DesktopHarnessConfig {
    fn default() -> Self {
        Self {
            gateway_base_url: "http://localhost:3000".to_string(),
            rust_compute_url: "http://localhost:4000".to_string(),
            device_id: "craft-desktop-local".to_string(),
        }
    }
}

/// How long the desktop waits for the gateway to answer.
const GATEWAY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(30);

/// How long the desktop waits for the gateway to be reached.
const CONNECT_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5);

#[derive(Debug)]
pub struct DesktopAgentBridge {
    client: Client,
    config: DesktopHarnessConfig,
}

impl DesktopAgentBridge {
    #[must_use]
    pub fn new(config: DesktopHarnessConfig) -> Self {
        Self {
            // The client waits for the gateway.
            //
            // It used to wait for ever, so a gateway that was down left
            // the window hanging with no answer and no way of knowing that
            // it was waiting.
            client: Client::builder()
                .timeout(GATEWAY_TIMEOUT)
                .connect_timeout(CONNECT_TIMEOUT)
                .build()
                .unwrap_or_else(|_| Client::new()),
            config,
        }
    }

    #[must_use]
    pub fn control_plane_url(&self, path: &str) -> String {
        let base = self.config.gateway_base_url.trim_end_matches('/');
        format!("{base}/api/control-plane{path}")
    }

    #[must_use]
    pub fn compute_url(&self, path: &str) -> String {
        let base = self.config.rust_compute_url.trim_end_matches('/');
        format!("{base}{path}")
    }

    #[must_use]
    pub fn contract_checksum() -> String {
        load_schema_version().map_or_else(|_| "unknown".to_string(), |v| v.master_checksum)
    }

    pub async fn fetch_agent_status(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.control_plane_url("/agent/status"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn fetch_doctor_report(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.control_plane_url("/doctor"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn dispatch_pipeline(
        &self,
        goal: &str,
        task_id: Option<&str>,
    ) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url("/agent/pipelines"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .json(&json!({
                "goal": goal,
                "taskId": task_id,
                "surface": "tauri-desktop",
                "deviceId": self.config.device_id,
            }))
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn resume_pipeline(&self, pipeline_id: &str) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url(&format!("/agent/pipelines/{pipeline_id}/resume")))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    // === ATOMIC MULTI-FILE PATCH BATCH PARITY ===

    pub async fn list_patch_batches(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.control_plane_url("/agent/batches"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn stage_patch_batch(&self, payload: &Value) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url("/agent/batches/stage"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .json(payload)
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn approve_patch_batch(&self, batch_id: &str) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/approve")))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn reject_patch_batch(&self, batch_id: &str) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/reject")))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn rollback_patch_batch(
        &self,
        batch_id: &str,
        reason: &str,
    ) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/rollback")))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .json(&json!({
                "reason": reason,
                "surface": "tauri-desktop",
                "deviceId": self.config.device_id,
            }))
            .send()
            .await?
            .json::<Value>()
            .await
    }

    // === OFFLINE CARTRIDGE MARKETPLACE & SHA-256 EXCHANGE PARITY ===

    pub async fn list_cartridge_catalog(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.control_plane_url("/cartridges/catalog"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn install_starter_cartridge(&self, pack_id: &str) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url("/cartridges/install"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .json(&json!({ "packId": pack_id }))
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn export_cartridge_pack(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.control_plane_url("/cartridges/export"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn import_cartridge_pack(&self, pack: &Value) -> Result<Value, reqwest::Error> {
        self.client
            .post(self.control_plane_url("/cartridges/import"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .json(pack)
            .send()
            .await?
            .json::<Value>()
            .await
    }

    pub async fn probe_rust_compute(&self) -> Result<Value, reqwest::Error> {
        self.client
            .get(self.compute_url("/compute/health"))
            .header("X-Craft-Contract-Checksum", Self::contract_checksum())
            .send()
            .await?
            .json::<Value>()
            .await
    }
}
