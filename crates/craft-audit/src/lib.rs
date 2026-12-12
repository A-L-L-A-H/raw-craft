//! Tamper-evident SHA-256 hash-chained audit ledger & HMAC-SHA256 webhook signature verifier.

use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditHashInput {
    pub previous_hash: String,
    pub workspace_id: String,
    pub actor_id: String,
    pub action: String,
    pub target: String,
    pub payload_json: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditHashResult {
    pub engine: String,
    pub hash: String,
    pub previous_hash: String,
    pub algorithm: String,
}

#[must_use]
pub fn compute_audit_hash(input: &AuditHashInput) -> AuditHashResult {
    let preimage = [
        input.previous_hash.as_str(),
        input.workspace_id.as_str(),
        input.actor_id.as_str(),
        input.action.as_str(),
        input.target.as_str(),
        input.payload_json.as_str(),
        input.timestamp.as_str(),
    ]
    .join("|");

    let mut hasher = Sha256::new();
    hasher.update(preimage.as_bytes());
    let hash = hex::encode(hasher.finalize());

    AuditHashResult {
        engine: "rust-compute".to_string(),
        hash,
        previous_hash: input.previous_hash.clone(),
        algorithm: "SHA-256".to_string(),
    }
}

#[must_use]
pub fn sign_webhook_payload(secret: &str, timestamp: &str, raw_body: &str) -> Option<String> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(format!("{timestamp}.{raw_body}").as_bytes());
    let bytes = mac.finalize().into_bytes();
    Some(format!("sha256={}", hex::encode(bytes)))
}
