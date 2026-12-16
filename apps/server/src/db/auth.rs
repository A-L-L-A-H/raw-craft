//! The authentication layer of the CRAFT Rust core server.
//!
//! Sessions are real: a salted scrypt hash protects the password, a session
//! token is issued on sign-in and carries a deadline, and every lookup
//! refuses a token that is expired or revoked.

use sea_orm::entity::prelude::{ActiveModelTrait, EntityTrait};
use sea_orm::DatabaseConnection;
use sea_orm::{ConnectionTrait, Statement, Value};
use serde::Serialize;

use crate::db::entities::craft_sessions::Entity as CraftSessions;

/// How long a session stays valid.
pub const SESSION_TTL_MS: i64 = 12 * 60 * 60 * 1000;

/// The parameters used to protect a password.
///
/// They are the ones the data plane uses, so a password that was hashed on
/// one side is verified on the other.
const KEY_LEN: usize = 64;
const SALT_LEN: usize = 16;
/// The cost of the derivation.
const SCRYPT_LOG_N: u8 = 14;
const SCRYPT_R: u32 = 8;
const SCRYPT_P: u32 = 1;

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

impl std::fmt::Display for AuthError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let text = match self {
            Self::InvalidCredentials => "The credentials did not match a user.",
            Self::UnknownUser => "The user does not exist.",
            Self::InvalidSession => "The session is expired, revoked or unknown.",
            Self::AlreadyClaimed => "The workspace admin has already been claimed.",
        };
        formatter.write_str(text)
    }
}

impl std::error::Error for AuthError {}

/// Hashes a password with a random salt.
///
/// The stored value is `<salt hex>:<hash hex>`, the same shape the data
/// plane stores, so a session that was issued on one side is honoured on the
/// other.
#[must_use]
pub fn hash_password(password: &str) -> String {
    let mut salt = [0u8; SALT_LEN];
    fill_random(&mut salt);
    let salt_hex = hex_encode(&salt);
    let derived = derive_key(password.as_bytes(), salt_hex.as_bytes());
    format!("{salt_hex}:{}", hex_encode(&derived))
}

/// Verifies a password against a stored hash.
///
/// Both shapes are accepted: the one the data plane stores and the one this
/// server used to store, so a database that holds either can be signed in to.
#[must_use]
pub fn verify_password(password: &str, stored: &str) -> bool {
    let (salt_hex, hash_hex) = if let Some((salt, hash)) = stored.split_once(':') {
        (salt, hash)
    } else {
        // The shape this server used to write.
        let Some(rest) = stored.strip_prefix("scrypt$") else {
            return false;
        };
        let Some((salt, hash)) = rest.split_once('$') else {
            return false;
        };
        (salt, hash)
    };

    let Some(expected) = hex_decode(hash_hex) else {
        return false;
    };
    // The salt is the text the data plane wrote, so it is used as it is
    // rather than as the bytes it stands for. The two sides have to use the
    // salt in the same way, or a password that was hashed on one side would
    // not verify on the other.
    let derived = derive_key(password.as_bytes(), salt_hex.as_bytes());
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

/// Converts the deadlines that were written as a date and a time.
///
/// The deadline is a number of milliseconds now, and it used to be a date
/// and a time written as text. The rows that hold the old form are
/// converted, so a session that was written before the change is read the
/// same way — and it is refused when it has passed, which it was not
/// before: the comparison was made on the text, and a date that begins
/// with a two came after a number that begins with a one.
pub async fn normalize_session_deadlines(db: &DatabaseConnection) -> Result<usize, AuthError> {
    let rows = db
        .query_all(Statement::from_string(
            db.get_database_backend(),
            "SELECT \"token\", \"expires_at\" FROM \"craft_sessions\" WHERE \"expires_at\" IS NOT NULL AND \"expires_at\" != ''"
                .to_string(),
        ))
        .await
        .map_err(|_| AuthError::InvalidSession)?;

    let mut converted = 0usize;
    for row in rows {
        let token: Option<String> = row.try_get_by("token").ok().flatten();
        let raw: Option<String> = row.try_get_by("expires_at").ok().flatten();
        let (Some(token), Some(raw)) = (token, raw) else {
            continue;
        };
        let trimmed = raw.trim();
        // The form that is already right is left alone.
        if trimmed.len() == 13 && trimmed.bytes().all(|b| b.is_ascii_digit()) {
            continue;
        }
        let millis = parse_deadline(trimmed);
        // The values are bound to the statement, not written into it.
        db.execute(Statement::from_sql_and_values(
            db.get_database_backend(),
            "UPDATE \"craft_sessions\" SET \"expires_at\" = ? WHERE \"token\" = ?".to_string(),
            vec![Value::from(millis.to_string()), Value::from(token)],
        ))
        .await
        .map_err(|_| AuthError::InvalidSession)?;
        converted += 1;
    }
    Ok(converted)
}

/// The deadline of a session, as a number of milliseconds.
///
/// A deadline that cannot be read is zero, so the session it belongs to has
/// passed and is refused.
fn parse_deadline(raw: &str) -> i64 {
    let trimmed = raw.trim();

    // A number of milliseconds, however many digits it has.
    if !trimmed.is_empty() && trimmed.bytes().all(|b| b.is_ascii_digit()) {
        let Ok(value) = trimmed.parse::<i64>() else {
            return 0;
        };
        // A number that small is before the year two thousand and one, in
        // either reading — so the session it belongs to has passed, and it
        // is refused.
        if value < 1_000_000_000_000 {
            return 0;
        }
        return value;
    }

    // A date and a time, in the forms a date is written in.
    //
    // The forms are the ones the data plane reads, so a deadline that
    // one of them understands is understood here as well. The RFC 3339
    // form was the only one that was read — so a deadline written as
    // "2026-12-12 00:00:00" was a deadline that had passed here and a
    // deadline that was still ahead there. So the same session was live
    // in one plane and expired in the other.
    if let Ok(parsed) = chrono::DateTime::parse_from_rfc3339(trimmed) {
        return parsed.timestamp_millis();
    }
    // The form of the SQL: a date and a time, with a space between
    // them and no zone of its own — which is the local time of the
    // machine that wrote it.
    for format in ["%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%dT%H:%M:%S%.f"] {
        if let Ok(parsed) = chrono::NaiveDateTime::parse_from_str(trimmed, format) {
            return parsed.and_utc().timestamp_millis();
        }
    }
    0
}

/// Reads the session a token refers to.
///
/// A token that is unknown, expired or revoked resolves to nothing.
pub async fn read_session(
    db: &DatabaseConnection,
    token: &str,
) -> Result<Option<(String, String)>, AuthError> {
    // The deadline is read as it is written, so a session that was
    // written before the change is refused when it has passed.
    //
    // The deadline is read as a number — it used to be compared as text,
    // and a number of twelve digits comes after a number of thirteen — so
    // a session that had expired was accepted for another eleven hours.
    //
    // The old form of the deadline is converted when the server boots, not
    // on every lookup: so a check of a session does not write to the
    // table, and two readers of the same session do not race each other.
    let session = db
        .query_one(Statement::from_sql_and_values(
            db.get_database_backend(),
            "SELECT \"user_id\", \"expires_at\" FROM \"craft_sessions\" WHERE \"token\" = ?"
                .to_string(),
            vec![Value::from(token.to_string())],
        ))
        .await
        .map_err(|_| AuthError::InvalidSession)?;

    let Some(row) = session else {
        return Ok(None);
    };

    let user_id: Option<String> = row.try_get_by("user_id").ok().flatten();
    let raw_deadline: Option<String> = row.try_get_by("expires_at").ok().flatten();
    let deadline = parse_deadline(raw_deadline.as_deref().unwrap_or_default());

    // A deadline of zero is a deadline that cannot be read, so the session
    // it belongs to has passed and is refused.
    if deadline <= now_millis() {
        return Ok(None);
    }

    let Some(user_id) = user_id else {
        return Ok(None);
    };
    Ok(Some((user_id, token.to_string())))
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
    let now = now_millis();
    // The deadline is read as a number.
    //
    // It used to be compared as text, and the column is a text — so a
    // deadline that was written as a date and a time was compared with a
    // number, and the date came after the number. So a session that had
    // expired was listed as live, and the client saw a session the server
    // would refuse.
    //
    // The deadline is read in full and converted here, so a deadline that
    // was written in the old form is read the same way the lookup of a
    // session reads it.
    let rows = db
        .query_all(Statement::from_sql_and_values(
            db.get_database_backend(),
            "SELECT \"token\", \"device_label\", \"created_at\", \"expires_at\" FROM \"craft_sessions\" WHERE \"user_id\" = ? ORDER BY \"created_at\" DESC"
                .to_string(),
            vec![Value::from(user_id.to_string())],
        ))
        .await
        .map_err(|_| AuthError::InvalidSession)?;

    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let token: Option<String> = row.try_get_by("token").ok().flatten();
            let device_label: Option<String> = row.try_get_by("device_label").ok().flatten();
            let created_at: Option<String> = row.try_get_by("created_at").ok().flatten();
            let raw_deadline: Option<String> = row.try_get_by("expires_at").ok().flatten();
            let token = token?;

            // A session that has passed is not listed.
            if parse_deadline(raw_deadline.as_deref().unwrap_or_default()) <= now {
                return None;
            }

            Some(AuthSessionSummary {
                token_prefix: format!("{}…", token.chars().take(8).collect::<String>()),
                device_label: device_label.unwrap_or_default(),
                created_at: created_at.unwrap_or_default(),
                current: token == current_token,
            })
        })
        .take(8)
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
    // The derivation is scrypt, the same one the data plane uses. The two
    // sides have to agree on it, or a session that was issued on one side
    // would be refused on the other.
    // The parameters are fixed, so they cannot be invalid. If they were, the
    // derivation would be wrong rather than the password being accepted, so
    // it is refused.
    let Ok(params) = scrypt::Params::new(SCRYPT_LOG_N, SCRYPT_R, SCRYPT_P) else {
        return Vec::new();
    };
    let mut key = vec![0u8; KEY_LEN];
    if scrypt::scrypt(password, salt, &params, &mut key).is_err() {
        return Vec::new();
    }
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

#[cfg(test)]
mod deadline_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    /// The deadline is read the way the data plane reads it.
    ///
    /// The RFC 3339 form was the only one that was read — so a deadline
    /// written as "2026-12-12 00:00:00" was a deadline that had passed
    /// here and a deadline that was still ahead there. So the same
    /// session was live in one plane and expired in the other.
    #[test]
    fn the_deadline_is_read_the_way_the_data_plane_reads_it() {
        assert_eq!(parse_deadline("2026-12-12T00:00:00Z"), 1_797_033_600_000);
        // The form of the SQL: a date and a time, with a space between
        // them and no zone of its own.
        assert_eq!(parse_deadline("2026-12-12 00:00:00"), 1_797_033_600_000);
        assert_eq!(parse_deadline("2026-12-12 00:00:00.123"), 1_797_033_600_123);
        // A number of milliseconds.
        assert_eq!(parse_deadline("1797033600000"), 1_797_033_600_000);
        // A deadline that cannot be read is a deadline that has passed.
        assert_eq!(parse_deadline("not a deadline"), 0);
        assert_eq!(parse_deadline(""), 0);
    }

    use super::*;
    use sea_orm::Database;

    /// A session whose deadline was written as a date and a time is
    /// refused when it has passed.
    ///
    /// The deadline was compared as text, so a date that begins with a two
    /// came after a number that begins with a one — and a session that had
    /// passed an hour ago was accepted for another eleven hours.
    #[tokio::test]
    async fn a_session_that_has_passed_is_refused() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                "CREATE TABLE IF NOT EXISTS \"craft_sessions\" (
                    \"token\" TEXT PRIMARY KEY,
                    \"user_id\" TEXT NOT NULL,
                    \"device_label\" TEXT NOT NULL DEFAULT 'Web Session',
                    \"created_at\" TEXT NOT NULL,
                    \"expires_at\" TEXT NOT NULL
                )"
                .to_string(),
            ))
            .await
            .expect("the table is made");

        // A deadline of an hour ago, written the old way.
        let past = chrono::Utc::now() - chrono::Duration::hours(1);
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                format!(
                    "INSERT INTO \"craft_sessions\" (\"token\", \"user_id\", \"device_label\", \"created_at\", \"expires_at\") VALUES ('tok-past', 'u1', 'D', 'now', '{}')",
                    past.to_rfc3339()
                ),
            ))
            .await
            .expect("the session is written");

        let read = read_session(&connection, "tok-past")
            .await
            .expect("the session is read");
        assert!(
            read.is_none(),
            "a session that has passed is refused, whatever shape its deadline has"
        );
    }

    /// A session whose deadline is still ahead is accepted.
    #[tokio::test]
    async fn a_session_that_is_still_good_is_accepted() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                "CREATE TABLE IF NOT EXISTS \"craft_sessions\" (
                    \"token\" TEXT PRIMARY KEY,
                    \"user_id\" TEXT NOT NULL,
                    \"device_label\" TEXT NOT NULL DEFAULT 'Web Session',
                    \"created_at\" TEXT NOT NULL,
                    \"expires_at\" TEXT NOT NULL
                )"
                .to_string(),
            ))
            .await
            .expect("the table is made");

        let future = chrono::Utc::now() + chrono::Duration::hours(1);
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                format!(
                    "INSERT INTO \"craft_sessions\" (\"token\", \"user_id\", \"device_label\", \"created_at\", \"expires_at\") VALUES ('tok-good', 'u1', 'D', 'now', '{}')",
                    future.to_rfc3339()
                ),
            ))
            .await
            .expect("the session is written");

        let read = read_session(&connection, "tok-good")
            .await
            .expect("the session is read");
        assert!(read.is_some(), "a session that is still good is accepted");
    }

    /// Makes a table of sessions for the tests.
    async fn session_table(connection: &DatabaseConnection) {
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                "CREATE TABLE IF NOT EXISTS \"craft_sessions\" (
                    \"token\" TEXT PRIMARY KEY,
                    \"user_id\" TEXT NOT NULL,
                    \"device_label\" TEXT NOT NULL DEFAULT 'Web Session',
                    \"created_at\" TEXT NOT NULL,
                    \"expires_at\" TEXT NOT NULL
                )"
                .to_string(),
            ))
            .await
            .expect("the table is made");
    }

    /// Writes a session with a deadline of the given text.
    async fn write_session(connection: &DatabaseConnection, token: &str, deadline: &str) {
        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                format!(
                    "INSERT INTO \"craft_sessions\" (\"token\", \"user_id\", \"device_label\", \"created_at\", \"expires_at\") VALUES ('{token}', 'u1', 'D', 'now', '{deadline}')"
                ),
            ))
            .await
            .expect("the session is written");
    }

    /// The list of the sessions agrees with the lookup of a session.
    ///
    /// The list compared the deadline as text, and the column is a text —
    /// so a deadline that was written as a date and a time came after a
    /// number. A session that had passed an hour ago was listed as live,
    /// and the client saw a session the server would refuse.
    #[tokio::test]
    async fn the_list_of_the_sessions_agrees_with_the_lookup_of_a_session() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        session_table(&connection).await;

        // A deadline that has passed, written the old way.
        let past = chrono::Utc::now() - chrono::Duration::hours(1);
        write_session(&connection, "tok-past", &past.to_rfc3339()).await;

        // A deadline that is still ahead, written the new way.
        let future = chrono::Utc::now() + chrono::Duration::hours(1);
        write_session(
            &connection,
            "tok-good",
            &future.timestamp_millis().to_string(),
        )
        .await;

        let listed = list_sessions(&connection, "u1", "tok-good")
            .await
            .expect("the sessions are listed");

        assert_eq!(
            listed.len(),
            1,
            "only the session that is still good is listed"
        );
        assert!(listed[0].current, "and it is the one the caller holds");
    }

    /// Looking a session up does not write to the table.
    ///
    /// The old form of the deadline was converted on every lookup — so a
    /// check of a session wrote to the table, and two readers of the same
    /// session raced each other.
    #[tokio::test]
    async fn looking_a_session_up_does_not_write_to_the_table() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        session_table(&connection).await;

        // A deadline of the old shape, which the conversion would rewrite.
        let future = chrono::Utc::now() + chrono::Duration::hours(1);
        write_session(&connection, "tok-good", &future.to_rfc3339()).await;

        let _ = read_session(&connection, "tok-good")
            .await
            .expect("the session is read");

        let deadline: Option<String> = connection
            .query_one(Statement::from_string(
                connection.get_database_backend(),
                "SELECT \"expires_at\" FROM \"craft_sessions\" WHERE \"token\" = 'tok-good'"
                    .to_string(),
            ))
            .await
            .expect("the deadline is read")
            .and_then(|row| row.try_get_by("expires_at").ok().flatten());

        assert_eq!(
            deadline,
            Some(future.to_rfc3339()),
            "the deadline is left as it was written"
        );
    }
}

#[cfg(test)]
mod tests {
    /// The value the data plane stores for a known password and salt.
    ///
    /// The two sides have to derive the same key from the same salt, or a
    /// session that was issued on one side would be refused on the other.
    const CROSS_RUNTIME_VECTOR: (&str, &str, &str) = (
        "secret-pw",
        "4840b083db175de9af63812c9435b8ec",
        "0f3deb3a8abaa14a84175dfc4f4d3d4b5fd8216a71a3978df71de21bfe173f3c8d98de9b319fed21b50625c1e58239b52d9cc760e4fd565611a0429e06ba152e",
    );

    /// A password the data plane hashed is verified on this side.
    #[test]
    fn verifies_a_password_the_data_plane_hashed() {
        let (password, salt, hash) = CROSS_RUNTIME_VECTOR;
        let stored = format!("{salt}:{hash}");
        assert!(
            verify_password(password, &stored),
            "the password the data plane hashed must verify here"
        );
        assert!(
            !verify_password("another-password", &stored),
            "a wrong password does not verify"
        );
    }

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
