//! The authorization code flow with PKCE S256, and the export of spans.
//!
//! The interface used to read a token from the environment and to count the
//! spans it had sent. A token that was placed there by hand expired without
//! anybody noticing, and the counter said four spans whatever happened, so
//! the telemetry it showed was a claim rather than a measurement.
//!
//! It also holds the redaction of the secrets of the interface. The token
//! of the caller travels in the address of the stream — and the error of
//! the client holds the whole address, so the token was on the screen of
//! the interface and in the log of it. So every text that is shown or
//! that is written down is put through the redaction first.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::Write;
use std::path::PathBuf;

/// What is written in the place of a secret.
pub(crate) const REDACTED: &str = "REDACTED";

/// The names of the fields whose value is a secret.
const SECRET_KEYS: &[&str] = &[
    "access_token",
    "accessToken",
    "id_token",
    "refresh_token",
    "session_token",
    "client_secret",
    "api_key",
    "apiKey",
    "authorization",
    "Authorization",
    "token",
    "Token",
];

/// Removes the secrets from a text.
///
/// The token of the caller travels in the address of the stream — and the
/// address travels in the error of the client. So the error is not shown
/// as it is, and the detail that is written down is put through this
/// first: the secret is taken out of it, and the rest of it is kept.
pub(crate) fn redact_secrets(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;

    while let Some((at, value_start, value_end)) = find_a_secret(rest) {
        out.push_str(&rest[..at]);
        out.push_str(&rest[at..value_start]);
        out.push_str(REDACTED);
        rest = &rest[value_end..];
    }
    out.push_str(rest);
    out
}

/// The place of the secret in a text.
///
/// It is the place of the name of the field, the place of the value that
/// follows it, and the place where the value ends — so the value can be
/// taken out of the text.
fn find_a_secret(text: &str) -> Option<(usize, usize, usize)> {
    let mut found: Option<(usize, usize, usize)> = None;

    for key in SECRET_KEYS {
        let mut from = 0usize;
        while let Some(offset) = text[from..].find(key) {
            let at = from + offset;
            from = at + key.len();

            // The name has to be a name of its own — so the name of a
            // field of the name of it is not a name.
            if text[..at]
                .chars()
                .next_back()
                .is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '-')
            {
                continue;
            }

            let after = &text[at + key.len()..];
            let Some((value_start, value_end)) = value_bounds(after) else {
                continue;
            };

            let bounds = (at, at + key.len() + value_start, at + key.len() + value_end);
            if found.is_none_or(|(held_at, _, _)| bounds.0 < held_at) {
                found = Some(bounds);
            }
            break;
        }
    }

    found
}

/// The place of the value of a field, in the text that follows the name.
///
/// The text that follows the name is one of three shapes: the sign of
/// the value and the value itself; the name of the value in quotes and
/// the value in quotes; or nothing of the sort.
fn value_bounds(after: &str) -> Option<(usize, usize)> {
    let trimmed = after.trim_start();
    let lead = after.len() - trimmed.len();

    // The name of the value is in quotes — so the sign of the value is
    // behind the closing quote of the name.
    let after_name = if trimmed.starts_with('"') || trimmed.starts_with('\'') {
        let quote = trimmed.chars().next()?;
        &trimmed[quote.len_utf8()..]
    } else {
        trimmed
    };
    let name_lead = trimmed.len() - after_name.len();

    let sign_trimmed = after_name.trim_start();
    let sign_lead = after_name.len() - sign_trimmed.len();
    let sign = sign_trimmed.chars().next()?;
    if sign != '=' && sign != ':' {
        return None;
    }

    let value_text = &sign_trimmed[1..];
    let value_trimmed = value_text.trim_start();
    let value_lead = value_text.len() - value_trimmed.len();
    let value_start = lead + name_lead + sign_lead + 1 + value_lead;
    let value_end = value_start + value_extent(value_trimmed);
    Some((value_start, value_end))
}

/// The length of the value of a field.
///
/// A value that is quoted is read to its closing quote — so the whole of
/// the secret is taken out and not only the beginning of it. A value
/// that names a scheme of its own is read to the end of it — so a token
/// that travels in an `Authorization` header is taken out whole.
fn value_extent(text: &str) -> usize {
    for scheme in ["Bearer ", "bearer ", "Basic ", "basic "] {
        if let Some(rest) = text.strip_prefix(scheme) {
            let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
            return scheme.len() + end;
        }
    }

    let first = text.chars().next();
    if let Some(quote @ ('"' | '\'')) = first {
        let rest = &text[quote.len_utf8()..];
        return match rest.find(quote) {
            Some(end) => quote.len_utf8() + end + quote.len_utf8(),
            None => text.len(),
        };
    }

    text.find(|c: char| {
        c.is_whitespace()
            || matches!(
                c,
                '&' | '#' | '?' | '"' | '\'' | ')' | ']' | '}' | '>' | ','
            )
    })
    .unwrap_or(text.len())
}

/// The path of the log of the interface.
///
/// The path may be named by the environment — so the log of a device is
/// where the operator of it wants it.
fn log_path() -> PathBuf {
    std::env::var("CRAFT_TUI_LOG").map_or_else(
        |_| std::env::temp_dir().join("craft-coding-agent-tui.log"),
        PathBuf::from,
    )
}

/// Writes the detail of a failure down, with the secrets taken out.
///
/// The detail is kept — so a failure that is hard to see is still a
/// thing that can be read — and the secret is not: the log holds the
/// place of it and not the secret itself.
pub(crate) fn log_redacted(scope: &str, detail: &str) {
    let line = format!(
        "{} [{}] {}\n",
        timestamp(),
        scope,
        redact_secrets(detail).trim_end()
    );
    let path = log_path();
    let written = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .and_then(|mut file| file.write_all(line.as_bytes()));
    // A log that cannot be written is not a reason to stop the
    // interface.
    let _ = written;
}

/// The moment of the line of the log.
fn timestamp() -> String {
    let millis = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0_u128, |d| d.as_millis());
    format!("{millis}")
}

/// The message the interface is told when the gateway cannot be reached.
///
/// The error of the client holds the whole address of the request — and
/// the address holds the token of the caller. So the error of the client
/// is never shown as it is: the interface is told that the gateway could
/// not be reached, and the detail is written down with the secret taken
/// out of it.
pub(crate) const GATEWAY_UNREACHABLE: &str = "the gateway could not be reached";

/// The message the interface is told, and the detail that is kept.
///
/// The kind of the failure says what happened — so the interface is told
/// a message that names it — and the detail of the failure is written
/// down with the secret taken out of it.
pub(crate) fn report_failure(scope: &str, what: &str, detail: &str) -> String {
    log_redacted(scope, detail);
    format!("{what}: {GATEWAY_UNREACHABLE}")
}

/// The message the interface is told when the answer of the server could
/// not be read.
///
/// The answer of the server is not a secret — so the message says what
/// happened, and the detail is written down all the same.
pub(crate) fn report_unreadable(scope: &str, what: &str, detail: &str) -> String {
    log_redacted(scope, detail);
    format!("{what}: the answer could not be read")
}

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

    /// The token of the caller is taken out of the address of the stream.
    ///
    /// The address travels in the error of the client — and the error was
    /// written down with the whole of it. So the token was in the log of
    /// the device.
    #[test]
    fn the_token_of_the_caller_is_taken_out_of_the_address_of_the_stream() {
        let address = "http://127.0.0.1:3000/api/control-plane/agent/stream?access_token=at_REAL_SESSION_TOKEN_abc123";
        let redacted = redact_secrets(address);

        assert!(
            !redacted.contains("at_REAL_SESSION_TOKEN_abc123"),
            "the token is not in the text any more: {redacted}"
        );
        assert!(
            redacted.contains("access_token="),
            "the name of the field is still there: {redacted}"
        );
        assert!(
            redacted.contains("/agent/stream"),
            "the address itself is still there: {redacted}"
        );
        assert!(
            redacted.contains(REDACTED),
            "the place of the secret says that a secret was there: {redacted}"
        );
    }

    /// The secret is taken out of every shape of a field.
    ///
    /// The shapes are the ones the answer of a server and the error of a
    /// client take — and every one of them held the secret.
    #[test]
    fn the_secret_is_taken_out_of_every_shape_of_a_field() {
        for text in [
            "access_token=at_SECRET_123",
            "access_token = at_SECRET_123",
            "access_token: at_SECRET_123",
            "access_token=at_SECRET_123&other=kept",
            "\"access_token\":\"at_SECRET_123\"",
            "'access_token': 'at_SECRET_123'",
            "access_token=Bearer at_SECRET_123",
            "Authorization: Bearer at_SECRET_123",
            "the url is http://h/stream?access_token=at_SECRET_123",
        ] {
            let redacted = redact_secrets(text);
            assert!(
                !redacted.contains("at_SECRET_123"),
                "the secret is not in the text any more: {text} -> {redacted}"
            );
            assert!(
                redacted.contains(REDACTED),
                "the place of the secret says that a secret was there: {text} -> {redacted}"
            );
        }
    }

    /// The text around the secret is kept.
    ///
    /// The log of the interface has to say what happened — so only the
    /// secret is taken out of it, and the rest of it stays.
    #[test]
    fn the_text_around_the_secret_is_kept() {
        let redacted = redact_secrets(
            "error sending request for url (http://127.0.0.1:3000/api/control-plane/agent/stream?access_token=at_SECRET_123)",
        );
        assert!(
            redacted.contains("error sending request for url"),
            "the error of the client is kept: {redacted}"
        );
        assert!(
            redacted.contains("127.0.0.1:3000"),
            "the address is kept: {redacted}"
        );
        assert!(
            redacted.contains(')'),
            "the shape of the error is kept: {redacted}"
        );
    }

    /// A word that is not a field of a secret is not taken out.
    ///
    /// The text of the interface talks about tokens — so a word that is
    /// only a word must not be redacted away.
    #[test]
    fn a_word_that_is_not_a_field_of_a_secret_is_not_taken_out() {
        for text in [
            "the token is not there",
            "a token refresh is due",
            "the accesstoken of the stream",
            "no secret here at all",
        ] {
            assert_eq!(
                redact_secrets(text),
                text,
                "the text is not touched: {text}"
            );
        }
    }

    /// The log of the interface holds no secret.
    ///
    /// The log is where the detail of a failure is kept — and the detail
    /// holds the address of the stream, and the address holds the token.
    #[test]
    fn the_log_of_the_interface_holds_no_secret() {
        let path = std::env::temp_dir().join(format!(
            "craft-tui-log-probe-{}-{:?}.log",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = std::fs::remove_file(&path);
        std::env::set_var("CRAFT_TUI_LOG", &path);

        log_redacted(
            "sse",
            "error sending request for url (http://127.0.0.1:3000/api/control-plane/agent/stream?access_token=at_REAL_SESSION_TOKEN_abc123)",
        );

        let written = std::fs::read_to_string(&path).expect("the log is read");
        assert!(
            !written.contains("at_REAL_SESSION_TOKEN_abc123"),
            "the token is not in the log: {written}"
        );
        assert!(
            written.contains("127.0.0.1:3000"),
            "the detail of the failure is kept: {written}"
        );
        assert!(
            written.contains("sse"),
            "the scope of the line is named: {written}"
        );

        std::env::remove_var("CRAFT_TUI_LOG");
        let _ = std::fs::remove_file(&path);
    }
}
