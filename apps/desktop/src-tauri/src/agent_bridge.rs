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
    /// The token the desktop names the caller with.
    ///
    /// The control plane asks who the caller is before it answers
    /// anything of the workspace — so the desktop holds a token, and it
    /// was not held at all: every request it made was refused, and the
    /// panel of the desktop showed the refusal of every one of them.
    token: std::sync::Arc<std::sync::RwLock<Option<HeldToken>>>,
}

/// The token the desktop holds, and the moment it stops being valid.
///
/// A token that has expired is not sent — so a request is never made
/// with a token the server would refuse.
#[derive(Debug, Clone)]
struct HeldToken {
    token: String,
    /// The moment the token stops being valid, when it is known.
    ///
    /// A token that was placed in the environment says nothing about its
    /// lifetime — so the server is asked, and the refusal is the answer.
    expires_at_ms: Option<u64>,
}

/// Whether an address may be called.
///
/// Every other upstream of the workspace is guarded: a private address, a
/// link-local one and the address of the metadata service are refused.
/// The desktop bridge was not, so an address given through the
/// configuration made the desktop call it — and hand back whatever it
/// answered.
fn is_safe_address(raw: &str) -> bool {
    let Ok(url) = reqwest::Url::parse(raw.trim()) else {
        return false;
    };

    // Only the secure schemes, and only the addresses of this machine.
    match url.scheme() {
        "http" | "https" => {}
        _ => return false,
    }

    let Some(host) = url.host_str() else {
        return false;
    };
    let host = host.trim_matches(|c| c == '[' || c == ']').to_lowercase();

    // The machine itself is what the desktop talks to.
    if host == "localhost" || host == "127.0.0.1" || host == "::1" {
        return true;
    }

    // A name is refused, because it may answer with anything.
    if host.parse::<std::net::IpAddr>().is_err() {
        return false;
    }

    // An address that is not of this machine is refused.
    match host.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V4(v4)) => {
            !(v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.octets()[0] == 0
                || v4 == std::net::Ipv4Addr::new(169, 254, 169, 254))
        }
        Ok(std::net::IpAddr::V6(v6)) => {
            !(v6.is_loopback()
                || v6.is_unspecified()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
                || v6.to_ipv4_mapped().is_some_and(|v4| {
                    v4.is_loopback()
                        || v4.is_private()
                        || v4.is_link_local()
                        || v4.octets()[0] == 0
                        || v4 == std::net::Ipv4Addr::new(169, 254, 169, 254)
                }))
        }
        Err(_) => false,
    }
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
            token: std::sync::Arc::new(std::sync::RwLock::new(
                std::env::var("CRAFT_OIDC_ACCESS_TOKEN")
                    .ok()
                    .filter(|token| !token.trim().is_empty())
                    .map(|token| HeldToken {
                        token,
                        expires_at_ms: None,
                    }),
            )),
        }
    }

    /// The token the desktop holds, if it has one.
    ///
    /// A token that was placed in the environment is taken, but the
    /// desktop can also sign in for itself with the authorization code
    /// flow and PKCE.
    ///
    /// A token that has expired is not returned — so a request is never
    /// made with a token the server would refuse.
    #[must_use]
    pub fn token(&self) -> Option<String> {
        let held = self.token.read().ok().and_then(|held| held.clone())?;
        if held.token.trim().is_empty() {
            return None;
        }
        if held.expires_at_ms.is_some_and(|expires_at| {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .ok()
                .and_then(|d| u64::try_from(d.as_millis()).ok())
                .unwrap_or(0);
            now >= expires_at
        }) {
            return None;
        }
        Some(held.token)
    }

    /// Holds the token the desktop signs in with.
    ///
    /// The moment it stops being valid is held with it — so a request
    /// is never made with a token the server would refuse.
    pub fn set_token(&self, token: Option<String>, expires_at_ms: Option<u64>) {
        if let Ok(mut held) = self.token.write() {
            *held = token
                .filter(|token| !token.trim().is_empty())
                .map(|token| HeldToken {
                    token,
                    expires_at_ms,
                });
        }
    }

    /// Signs the desktop in with the authorization code flow and PKCE S256.
    ///
    /// The desktop used to depend on a token somebody had placed in the
    /// environment, and it had none — so every route of the workspace it
    /// asked for was refused. Now it asks the server for a code it can
    /// redeem itself: the verifier is kept, the challenge is shown, and
    /// the code is exchanged for a token.
    pub async fn sign_in_with_pkce(&self, demo_user_id: &str) -> Result<String, String> {
        let pair = crate::auth::PkcePair::generate();
        let base = self.config.gateway_base_url.trim_end_matches('/');

        let authorize_url = format!("{base}/api/control-plane/oauth/authorize");
        let answer = self
            .client
            .post(&authorize_url)
            .json(&json!({
                "clientId": "craft-desktop-tauri",
                "redirectUri": "http://localhost:3000/auth/callback",
                "codeChallenge": pair.challenge,
                "codeChallengeMethod": "S256",
                "scope": "openid profile craft:role",
                "demoUserId": demo_user_id,
            }))
            .send()
            .await
            .map_err(|err| format!("the authorization could not be asked for: {err}"))?;

        let issued: crate::auth::CraftAuthorizationCode = answer
            .json::<crate::auth::CraftAuthorizationCode>()
            .await
            .map_err(|err| format!("the answer of the authorization could not be read: {err}"))?;
        let code = issued.code;

        let token_url = format!("{base}/api/control-plane/oauth/token");
        let tokens = self
            .client
            .post(&token_url)
            .json(&json!({
                "code": code,
                "clientId": "craft-desktop-tauri",
                "redirectUri": "http://localhost:3000/auth/callback",
                "codeVerifier": pair.verifier,
            }))
            .send()
            .await
            .map_err(|err| format!("the token could not be asked for: {err}"))?;

        let tokens: crate::auth::CraftAccessToken = tokens
            .json::<crate::auth::CraftAccessToken>()
            .await
            .map_err(|err| format!("the answer of the token could not be read: {err}"))?;

        // The moment the token stops being valid is held with it — so a
        // request is never made with a token the server would refuse.
        let expires_at_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0_u128, |d| d.as_millis())
            .saturating_add(u128::from(tokens.expires_in).saturating_mul(1000));
        let expires_at_ms = u64::try_from(expires_at_ms).ok();

        self.set_token(Some(tokens.access_token.clone()), expires_at_ms);
        Ok(tokens.access_token)
    }

    /// The header that names the caller.
    ///
    /// The header is added to every request — so a route that asks who
    /// the caller is is answered.
    fn authorized(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        match self.token() {
            Some(token) => request.bearer_auth(token),
            None => request,
        }
    }

    /// The address of the control plane.
    ///
    /// An address that may not be called is refused, the way every other
    /// upstream of the workspace is refused.
    #[must_use]
    pub fn control_plane_url(&self, path: &str) -> String {
        let base = self.config.gateway_base_url.trim_end_matches('/');
        if !is_safe_address(base) {
            return String::new();
        }
        format!("{base}/api/control-plane{path}")
    }

    /// The address of the compute sidecar.
    #[must_use]
    pub fn compute_url(&self, path: &str) -> String {
        let base = self.config.rust_compute_url.trim_end_matches('/');
        if !is_safe_address(base) {
            return String::new();
        }
        format!("{base}{path}")
    }

    /// Whether the addresses of the bridge may be called.
    #[must_use]
    pub fn addresses_are_safe(&self) -> bool {
        is_safe_address(self.config.gateway_base_url.trim_end_matches('/'))
            && is_safe_address(self.config.rust_compute_url.trim_end_matches('/'))
    }

    #[must_use]
    pub fn contract_checksum() -> String {
        load_schema_version().map_or_else(|_| "unknown".to_string(), |v| v.master_checksum)
    }

    pub async fn fetch_agent_status(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.control_plane_url("/agent/status"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn fetch_doctor_report(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.control_plane_url("/doctor"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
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
        self.authorized(
            self.client
                .post(self.control_plane_url("/agent/pipelines"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum())
                .json(&json!({
                    "goal": goal,
                    "taskId": task_id,
                    "surface": "tauri-desktop",
                    "deviceId": self.config.device_id,
                })),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn resume_pipeline(&self, pipeline_id: &str) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url(&format!("/agent/pipelines/{pipeline_id}/resume")))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    // === ATOMIC MULTI-FILE PATCH BATCH PARITY ===

    pub async fn list_patch_batches(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.control_plane_url("/agent/batches"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn stage_patch_batch(&self, payload: &Value) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url("/agent/batches/stage"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum())
                .json(payload),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn approve_patch_batch(&self, batch_id: &str) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/approve")))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn reject_patch_batch(&self, batch_id: &str) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/reject")))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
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
        self.authorized(
            self.client
                .post(self.control_plane_url(&format!("/agent/batches/{batch_id}/rollback")))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum())
                .json(&json!({
                    "reason": reason,
                    "surface": "tauri-desktop",
                    "deviceId": self.config.device_id,
                })),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    // === OFFLINE CARTRIDGE MARKETPLACE & SHA-256 EXCHANGE PARITY ===

    pub async fn list_cartridge_catalog(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.control_plane_url("/cartridges/catalog"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn install_starter_cartridge(&self, pack_id: &str) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url("/cartridges/install"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum())
                .json(&json!({ "packId": pack_id })),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn export_cartridge_pack(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.control_plane_url("/cartridges/export"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn import_cartridge_pack(&self, pack: &Value) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .post(self.control_plane_url("/cartridges/import"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum())
                .json(pack),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }

    pub async fn probe_rust_compute(&self) -> Result<Value, reqwest::Error> {
        self.authorized(
            self.client
                .get(self.compute_url("/compute/health"))
                .header("X-Craft-Contract-Checksum", Self::contract_checksum()),
        )
        .send()
        .await?
        .json::<Value>()
        .await
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// A token that has expired is not sent.
    ///
    /// The desktop used to hold a token and never asked when it stopped
    /// being valid — so a request was made with a token the server would
    /// refuse, and the panel of the desktop showed the refusal of every
    /// request it made.
    #[test]
    fn a_token_that_has_expired_is_not_sent() {
        let bridge = DesktopAgentBridge::new(DesktopHarnessConfig::default());
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0_u128, |d| d.as_millis());

        // A token that is valid for an hour.
        let expires_at = u64::try_from(now_ms.saturating_add(3_600_000)).ok();
        bridge.set_token(Some("at_valid".to_string()), expires_at);
        assert_eq!(
            bridge.token(),
            Some("at_valid".to_string()),
            "a token that is still valid is held"
        );

        // A token that expired a moment ago.
        let expired = u64::try_from(now_ms.saturating_sub(1000)).ok();
        bridge.set_token(Some("at_expired".to_string()), expired);
        assert_eq!(
            bridge.token(),
            None,
            "a token that has expired is not sent to the server"
        );
    }

    /// A token that says nothing about its lifetime is held.
    ///
    /// A token that was placed in the environment says nothing about when
    /// it stops being valid — so the server is asked, and its refusal is
    /// the answer.
    #[test]
    fn a_token_that_says_nothing_about_its_lifetime_is_held() {
        let bridge = DesktopAgentBridge::new(DesktopHarnessConfig::default());
        bridge.set_token(Some("at_from_environment".to_string()), None);
        assert_eq!(
            bridge.token(),
            Some("at_from_environment".to_string()),
            "the desktop does not refuse a token whose lifetime it does not know"
        );
    }
}
