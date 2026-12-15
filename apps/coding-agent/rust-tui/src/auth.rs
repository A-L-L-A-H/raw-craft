//! The authorization code flow with PKCE S256, and the export of spans.
//!
//! The interface used to read a token from the environment and to count the
//! spans it had sent. A token that was placed there by hand expired without
//! anybody noticing, and the counter said four spans whatever happened, so
//! the telemetry it showed was a claim rather than a measurement.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// The token the interface holds after it has signed in.
///
/// The names are the ones the server answers with — the server answers
/// with `access_token`, `token_type` and `expires_in`.
///
/// They used to be read as the camel case of them — so the answer of
/// the server could never be read, and the sign-in of the interface was
/// a code that could never succeed.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(crate) struct CraftAccessToken {
    pub(crate) access_token: String,
    pub(crate) token_type: String,
    pub(crate) expires_in: u64,
    #[serde(default)]
    pub(crate) scope: String,
}

/// The authorization code the server issued.
///
/// The server answers with `expiresIn` for this one — the names of the
/// answer are not the same for every field of it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CraftAuthorizationCode {
    pub(crate) code: String,
    #[serde(default)]
    pub(crate) expires_in: u64,
}

/// The verifier and the challenge it produces.
///
/// The verifier is a secret the client keeps and the challenge is what it
/// shows the server, so the server can check the code was issued to
/// somebody who holds the verifier.
#[derive(Debug, Clone)]
pub(crate) struct PkcePair {
    pub(crate) verifier: String,
    pub(crate) challenge: String,
}

impl PkcePair {
    /// Creates a verifier and the challenge that goes with it.
    ///
    /// The verifier is 32 random bytes, which is well above the length the
    /// server insists on, and the challenge is the SHA-256 of it in the
    /// base64url form the specification asks for.
    #[must_use]
    pub(crate) fn generate() -> Self {
        let mut bytes = [0_u8; 32];
        rand::thread_rng().fill_bytes(&mut bytes);
        let verifier = URL_SAFE_NO_PAD.encode(bytes);
        let challenge = Self::challenge_for(&verifier);
        Self {
            verifier,
            challenge,
        }
    }

    /// The challenge of a verifier.
    #[must_use]
    pub(crate) fn challenge_for(verifier: &str) -> String {
        let digest = Sha256::digest(verifier.as_bytes());
        URL_SAFE_NO_PAD.encode(digest)
    }
}

/// One span the interface recorded.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CraftSpanRecord {
    pub(crate) trace_id: String,
    pub(crate) span_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) parent_span_id: Option<String>,
    pub(crate) name: String,
    pub(crate) duration_ms: f64,
    pub(crate) status: String,
    #[serde(default)]
    pub(crate) attributes: std::collections::BTreeMap<String, String>,
}

/// The spans of one run, in the shape the collector takes them.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpResourceSpans {
    pub(crate) resource_spans: Vec<OtlpScopeSpans>,
}

/// The spans of one service.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpScopeSpans {
    pub(crate) resource: OtlpResource,
    pub(crate) scope_spans: Vec<OtlpScope>,
}

/// The service the spans belong to.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpResource {
    pub(crate) attributes: Vec<OtlpAttribute>,
}

/// One group of spans.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpScope {
    pub(crate) spans: Vec<OtlpSpan>,
}

/// One attribute of a span.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpAttribute {
    pub(crate) key: String,
    pub(crate) value: OtlpAttributeValue,
}

/// The value of an attribute.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpAttributeValue {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) string_value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) int_value: Option<i64>,
}

/// The status of a span.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpStatus {
    pub(crate) code: String,
}

/// One span in the shape the collector takes it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OtlpSpan {
    pub(crate) trace_id: String,
    pub(crate) span_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) parent_span_id: Option<String>,
    pub(crate) name: String,
    pub(crate) duration_ms: f64,
    pub(crate) status: OtlpStatus,
    #[serde(default)]
    pub(crate) attributes: Vec<OtlpAttribute>,
}

impl CraftSpanRecord {
    /// The span in the shape the collector takes it.
    #[must_use]
    pub(crate) fn to_otlp(&self) -> OtlpSpan {
        OtlpSpan {
            trace_id: self.trace_id.clone(),
            span_id: self.span_id.clone(),
            parent_span_id: self.parent_span_id.clone(),
            name: self.name.clone(),
            duration_ms: self.duration_ms,
            status: OtlpStatus {
                code: self.status.clone(),
            },
            attributes: self
                .attributes
                .iter()
                .map(|(key, value)| OtlpAttribute {
                    key: key.clone(),
                    value: OtlpAttributeValue {
                        string_value: Some(value.clone()),
                        int_value: None,
                    },
                })
                .collect(),
        }
    }
}

/// The payload the collector takes.
#[must_use]
pub(crate) fn build_otlp_payload(
    service_name: &str,
    spans: &[CraftSpanRecord],
) -> OtlpResourceSpans {
    OtlpResourceSpans {
        resource_spans: vec![OtlpScopeSpans {
            resource: OtlpResource {
                attributes: vec![OtlpAttribute {
                    key: "service.name".to_string(),
                    value: OtlpAttributeValue {
                        string_value: Some(service_name.to_string()),
                        int_value: None,
                    },
                }],
            },
            scope_spans: vec![OtlpScope {
                spans: spans.iter().map(CraftSpanRecord::to_otlp).collect(),
            }],
        }],
    }
}

/// A random identifier of a trace or a span.
#[must_use]
pub(crate) fn random_hex_id(byte_length: usize) -> String {
    let mut bytes = vec![0_u8; byte_length];
    rand::thread_rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The answer of the server can be read.
    ///
    /// The server answers with `access_token`, `token_type` and
    /// `expires_in` — the names of the answer of the standard of OAuth.
    /// They used to be read as the camel case of them, so the answer of
    /// the server could never be read and the sign-in of the interface
    /// was a code that could never succeed.
    #[test]
    fn the_answer_of_the_server_can_be_read() {
        let answer = r#"{"access_token":"at_abc","token_type":"Bearer","expires_in":3600}"#;
        let token: CraftAccessToken = serde_json::from_str(answer).expect("the answer is read");
        assert_eq!(token.access_token, "at_abc");
        assert_eq!(token.token_type, "Bearer");
        assert_eq!(token.expires_in, 3600);
    }

    /// The code of the server can be read.
    #[test]
    fn the_code_of_the_server_can_be_read() {
        let answer = r#"{"code":"craft_ac_abc","expiresIn":60}"#;
        let code: CraftAuthorizationCode =
            serde_json::from_str(answer).expect("the answer is read");
        assert_eq!(code.code, "craft_ac_abc");
        assert_eq!(code.expires_in, 60);
    }

    #[test]
    fn the_challenge_of_a_verifier_is_the_sha256_of_it() {
        let verifier = "craft-pkce-verifier-99bellum-d1-test";
        let expected = {
            // The same computation the TypeScript side performs.
            use sha2::Digest as _;
            let digest = Sha256::digest(verifier.as_bytes());
            URL_SAFE_NO_PAD.encode(digest)
        };
        assert_eq!(PkcePair::challenge_for(verifier), expected);
    }

    #[test]
    fn a_generated_verifier_is_long_enough_for_the_server() {
        let pair = PkcePair::generate();
        assert!(
            pair.verifier.len() >= 32,
            "the verifier has to satisfy the length the server insists on"
        );
        assert_eq!(
            pair.challenge,
            PkcePair::challenge_for(&pair.verifier),
            "the challenge is the challenge of the verifier"
        );
        assert!(
            !pair.challenge.contains('+')
                && !pair.challenge.contains('/')
                && !pair.challenge.contains('='),
            "the challenge is in the base64url form"
        );
    }

    #[test]
    fn two_generated_pairs_are_different() {
        let a = PkcePair::generate();
        let b = PkcePair::generate();
        assert_ne!(a.verifier, b.verifier);
        assert_ne!(a.challenge, b.challenge);
    }

    #[test]
    fn the_payload_carries_the_spans_that_were_recorded() {
        let span = CraftSpanRecord {
            trace_id: "trace-1".to_string(),
            span_id: "span-1".to_string(),
            parent_span_id: None,
            name: "verifier.gates".to_string(),
            duration_ms: 12.5,
            status: "OK".to_string(),
            attributes: std::collections::BTreeMap::from([(
                "check".to_string(),
                "boundaries".to_string(),
            )]),
        };

        let payload = build_otlp_payload("craft-coding-agent-tui", &[span]);
        let encoded = serde_json::to_string(&payload).expect("the payload is JSON");

        assert!(encoded.contains("resourceSpans"));
        assert!(encoded.contains("craft-coding-agent-tui"));
        assert!(encoded.contains("verifier.gates"));
        assert!(encoded.contains("boundaries"));
        assert!(encoded.contains("12.5"));

        // The payload round-trips, so the collector reads what was sent.
        let parsed: OtlpResourceSpans =
            serde_json::from_str(&encoded).expect("the payload is readable");
        assert_eq!(parsed.resource_spans.len(), 1);
        assert_eq!(parsed.resource_spans[0].scope_spans[0].spans.len(), 1);
        assert_eq!(
            parsed.resource_spans[0].scope_spans[0].spans[0].name,
            "verifier.gates"
        );
    }

    #[test]
    fn an_empty_run_carries_no_spans() {
        let payload = build_otlp_payload("craft-coding-agent-tui", &[]);
        assert!(payload.resource_spans[0].scope_spans[0].spans.is_empty());
    }
}
