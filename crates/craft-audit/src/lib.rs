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

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The value the edge worker signs for a known payload.
    ///
    /// The signing lived here and nothing called it, so the edge worker
    /// carried its own implementation of the same thing. The two sides have
    /// to sign the same payload the same way, or a webhook the edge worker
    /// sends would be refused by a receiver that checks the signature with
    /// this crate.
    const CROSS_RUNTIME_VECTOR: (&str, &str, &str, &str) = (
        "craft-webhook-secret",
        "1735689600",
        r#"{"eventType":"craft.brain.synced","workspaceId":"ws-studio-zero"}"#,
        "sha256=a067dfa41531de59482def5c742b883d521954ca0939ffaa6ac943bee893e140",
    );

    #[test]
    fn signs_a_payload_the_edge_worker_signs_the_same_way() {
        let (secret, timestamp, raw_body, expected) = CROSS_RUNTIME_VECTOR;
        let signature =
            sign_webhook_payload(secret, timestamp, raw_body).expect("the payload is signed");
        assert_eq!(signature, expected);
    }

    #[test]
    fn a_different_payload_is_signed_differently() {
        let (secret, timestamp, raw_body, _) = CROSS_RUNTIME_VECTOR;
        let other = sign_webhook_payload(secret, timestamp, "{}").expect("the payload is signed");
        assert_ne!(
            other,
            sign_webhook_payload(secret, timestamp, raw_body).expect("the payload is signed")
        );
    }
}
