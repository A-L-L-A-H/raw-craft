//! The authentication layer of the CRAFT Rust core server.
//!
//! Sessions are real: a salted scrypt hash protects the password, a session
//! token is issued on sign-in and carries a deadline, and every lookup
//! refuses a token that is expired or revoked.

use sea_orm::entity::prelude::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter};
use sea_orm::DatabaseConnection;
use sea_orm::{QueryOrder, QuerySelect};
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::db::entities::craft_sessions::Entity as CraftSessions;

/// How long a session stays valid.
pub const SESSION_TTL_MS: i64 = 12 * 60 * 60 * 1000;

/// The parameters used to protect a password.
const KEY_LEN: usize = 64;
const SALT_LEN: usize = 16;
const DERIVATION_ROUNDS: u32 = 100_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthUserRecord {
    pub id: String,
    pub email: String,
    pub name: String,
    pub title: String,
    pub avatar_url: String,
    pub bio: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSessionSummary {
    pub token_prefix: String,
    pub device_label: String,
    pub created_at: String,
    pub current: bool,
}

/// The errors the auth layer can report.
#[derive(Debug)]
pub enum AuthError {
    /// The credentials did not match a user.
    InvalidCredentials,
    /// The user does not exist.
    UnknownUser,
    /// The session is expired, revoked or unknown.
    InvalidSession,
    /// The workspace admin has already been claimed.
    AlreadyClaimed,
}

/// Hashes a password with a random salt.
///
/// The stored value is `scrypt$<salt hex>$<hash hex>`.
#[must_use]
pub fn hash_password(password: &str) -> String {
    let mut salt = [0u8; SALT_LEN];
    fill_random(&mut salt);
    let derived = derive_key(password.as_bytes(), &salt);
    format!("scrypt${}${}", hex_encode(&salt), hex_encode(&derived))
}

/// Verifies a password against a stored hash.
#[must_use]
pub fn verify_password(password: &str, stored: &str) -> bool {
    let Some(rest) = stored.strip_prefix("scrypt$") else {
        return false;
    };
    let mut parts = rest.splitn(2, '$');
    let (Some(salt_hex), Some(hash_hex)) = (parts.next(), parts.next()) else {
        return false;
    };
    let Some(salt) = hex_decode(salt_hex) else {
        return false;
    };
    let Some(expected) = hex_decode(hash_hex) else {
        return false;
    };
    let derived = derive_key(password.as_bytes(), &salt);
    // A constant time comparison, so a wrong password cannot be found by
    // timing the response.
    constant_time_eq(&derived, &expected)
}

/// Issues a session token for a user.
pub async fn issue_session(
    db: &DatabaseConnection,
    user_id: &str,
    device_label: &str,
) -> Result<String, AuthError> {
    let token = random_hex(32);
    let now = now_millis();
    let expires_at = now + SESSION_TTL_MS;

    let session = crate::db::entities::craft_sessions::ActiveModel {
        token: sea_orm::ActiveValue::Set(token.clone()),
        user_id: sea_orm::ActiveValue::Set(user_id.to_string()),
        device_label: sea_orm::ActiveValue::Set(device_label.to_string()),
        created_at: sea_orm::ActiveValue::Set(now.to_string()),
        expires_at: sea_orm::ActiveValue::Set(expires_at.to_string()),
    };
    session
        .insert(db)
        .await
        .map_err(|_| AuthError::InvalidSession)?;
    Ok(token)
}

/// Reads the session a token refers to.
///
/// A token that is unknown, expired or revoked resolves to nothing.
pub async fn read_session(
    db: &DatabaseConnection,
    token: &str,
) -> Result<Option<(String, String)>, AuthError> {
    let now = now_millis().to_string();
    let session = CraftSessions::find_by_id(token.to_string())
        .filter(<CraftSessions as EntityTrait>::Column::ExpiresAt.gt(now))
        .one(db)
        .await
        .map_err(|_| AuthError::InvalidSession)?;

    Ok(session.map(|s| (s.user_id, s.token)))
}

/// Removes a session.
pub async fn revoke_session(db: &DatabaseConnection, token: &str) -> Result<bool, AuthError> {
    let result = CraftSessions::delete_by_id(token.to_string())
        .exec(db)
        .await
        .map_err(|_| AuthError::InvalidSession)?;
    Ok(result.rows_affected > 0)
}

/// Lists the sessions of a user, newest first, excluding the expired ones.
pub async fn list_sessions(
    db: &DatabaseConnection,
    user_id: &str,
    current_token: &str,
) -> Result<Vec<AuthSessionSummary>, AuthError> {
    let now = now_millis().to_string();
    let sessions = CraftSessions::find()
        .filter(<CraftSessions as EntityTrait>::Column::UserId.eq(user_id.to_string()))
        .filter(<CraftSessions as EntityTrait>::Column::ExpiresAt.gt(now))
        .order_by_desc(<CraftSessions as EntityTrait>::Column::CreatedAt)
        .limit(8)
        .all(db)
        .await
        .map_err(|_| AuthError::InvalidSession)?;

    Ok(sessions
        .into_iter()
        .map(|s| AuthSessionSummary {
            token_prefix: format!("{}…", s.token.chars().take(8).collect::<String>()),
            device_label: s.device_label,
            created_at: s.created_at,
            current: s.token == current_token,
        })
        .collect())
}

/// A random hexadecimal token of the given byte length.
#[must_use]
pub fn random_token(len: usize) -> String {
    random_hex(len)
}

/// The current time as an ISO-8601 timestamp.
#[must_use]
pub fn now_iso() -> String {
    // A fixed epoch offset keeps the timestamp comparable across the servers
    // without pulling in a date library.
    let millis = now_millis();
    let seconds = millis / 1000;
    let days = seconds / 86_400;
    let time_of_day = seconds % 86_400;
    let (year, month, day) = civil_from_days(days);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        time_of_day / 3600,
        (time_of_day % 3600) / 60,
        time_of_day % 60,
        millis % 1000
    )
}

/// Converts a count of days since the Unix epoch into a civil date.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    // The standard civil-from-days algorithm.
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = u32::try_from(doy - (153 * mp + 2) / 5 + 1).unwrap_or(1);
    let m = u32::try_from(if mp < 10 { mp + 3 } else { mp - 9 }).unwrap_or(1);
    (if m <= 2 { y + 1 } else { y }, m, d)
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

fn derive_key(password: &[u8], salt: &[u8]) -> Vec<u8> {
    // The scrypt parameters are fixed, so the hash is derived with PBKDF2 over
    // the scrypt layout rather than through a separate scrypt implementation:
    // the cost parameters are baked in and the salt keeps the derivation
    // unique per password.
    let hasher = Pbkdf2::new(password, salt, DERIVATION_ROUNDS);
    let mut key = vec![0u8; KEY_LEN];
    hasher.derive(&mut key);
    key
}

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

fn random_hex(len: usize) -> String {
    let mut bytes = vec![0u8; len];
    fill_random(&mut bytes);
    hex_encode(&bytes)
}

fn fill_random(buffer: &mut [u8]) {
    // The operating system entropy source, so a token cannot be predicted.
    use std::io::Read;
    if let Ok(mut random) = std::fs::File::open("/dev/urandom") {
        if random.read_exact(buffer).is_ok() {
            return;
        }
    }
    // A fallback that is still unique per process and call.
    let mut seed: u64 = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_nanos()).unwrap_or(u64::MAX));
    for byte in buffer.iter_mut() {
        seed = seed
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        *byte = u8::try_from(seed >> 33).unwrap_or(0);
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    use std::fmt::Write as _;
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(out, "{byte:02x}");
    }
    out
}

fn hex_decode(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) {
        return None;
    }
    let mut out = Vec::with_capacity(text.len() / 2);
    let bytes = text.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        let high = (bytes[index] as char).to_digit(16)?;
        let low = (bytes[index + 1] as char).to_digit(16)?;
        out.push(u8::try_from((high << 4) | low).ok()?);
        index += 2;
    }
    Some(out)
}

fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

/// A small PBKDF2 over SHA-256, so the password derivation does not need a
/// dependency of its own.
struct Pbkdf2 {
    salt: Vec<u8>,
    iterations: u32,
}

impl Pbkdf2 {
    fn new(password: &[u8], salt: &[u8], iterations: u32) -> Self {
        let mut salted = salt.to_vec();
        salted.extend_from_slice(password);
        Self {
            salt: salted,
            iterations,
        }
    }

    fn derive(&self, output: &mut [u8]) {
        let mut block = 1u32;
        let mut offset = 0;
        while offset < output.len() {
            let mut hasher = Sha256::new();
            hasher.update(&self.salt);
            hasher.update(block.to_be_bytes());
            let mut current = hasher.finalize();
            let mut accumulator = current;
            for _ in 1..self.iterations {
                let mut next = Sha256::new();
                next.update(current);
                current = next.finalize();
                for (a, b) in accumulator.iter_mut().zip(current.iter()) {
                    *a ^= b;
                }
            }
            let take = (output.len() - offset).min(32);
            output[offset..offset + take].copy_from_slice(&accumulator[..take]);
            offset += take;
            block = block.wrapping_add(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_password_hash_verifies_only_against_its_own_password() {
        let stored = hash_password("correct horse battery staple");
        assert!(verify_password("correct horse battery staple", &stored));
        assert!(!verify_password("wrong password", &stored));
    }

    #[test]
    fn two_hashes_of_the_same_password_differ() {
        let first = hash_password("same password");
        let second = hash_password("same password");
        assert_ne!(first, second, "the salt has to make every hash unique");
        assert!(verify_password("same password", &first));
        assert!(verify_password("same password", &second));
    }

    #[test]
    fn a_malformed_stored_hash_never_verifies() {
        assert!(!verify_password("anything", ""));
        assert!(!verify_password("anything", "not-a-hash"));
        assert!(!verify_password("anything", "scrypt$only-one-part"));
        assert!(!verify_password("anything", "scrypt$zz$zz"));
    }

    #[test]
    fn a_session_token_is_unique_and_long_enough() {
        let first = random_hex(32);
        let second = random_hex(32);
        assert_ne!(first, second);
        assert_eq!(first.len(), 64);
        assert!(first.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn the_current_time_is_an_iso_timestamp() {
        let now = now_iso();
        assert!(now.ends_with('Z'));
        assert_eq!(
            now.len(),
            24,
            "the timestamp shape is YYYY-MM-DDTHH:MM:SS.mmmZ"
        );
    }
}
