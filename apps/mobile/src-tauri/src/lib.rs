use serde::{Deserialize, Serialize};

pub mod commands;

/// The state the mobile application holds.
#[derive(Debug)]
pub struct MobileState;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobileRuntimeStatus {
    pub app_id: &'static str,
    pub platform: &'static str,
    pub sdk_gate: &'static str,
    pub local_first_sync: bool,
    pub sse_event_bus: bool,
    pub bootstrap_route: &'static str,
    pub sync_push_route: &'static str,
    pub sync_pull_route: &'static str,
    pub events_stream_route: &'static str,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobileQueuedMutation {
    pub mutation_id: String,
    pub model: String,
    pub record_id: String,
    pub workspace_id: String,
    pub op: String,
    pub hlc: String,
}

/// Returns the canonical mobile native bridge capabilities aligned with `@craft/sdk`
/// and `contracts/api-routes.json`.
#[must_use]
pub fn mobile_runtime_status() -> MobileRuntimeStatus {
    MobileRuntimeStatus {
        app_id: "@craft/mobile",
        platform: "tauri-v2-mobile",
        sdk_gate: "@craft/sdk",
        // The mobile client has neither of them.
        //
        // It was told that it had both, so anything that trusted the
        // flags believed a client with no outbox, no way to push and no
        // stream was a client that had all three.
        local_first_sync: false,
        sse_event_bus: false,
        bootstrap_route: "/api/bootstrap",
        sync_push_route: "/api/sync/push",
        sync_pull_route: "/api/sync/pull",
        events_stream_route: "/api/events/stream",
    }
}

/// Validates a mobile HLC string (`<13-digit-ms>#<4-digit-counter>@<device-id>`)
/// before enqueuing to the native offline outbox.
///
/// The rules are the ones the TypeScript and the Rust engines of the sync
/// protocol apply, so a clock the mobile accepts is a clock they accept
/// too. The device id used to be checked for its length only, so a clock
/// with a space or a mark in the device id was accepted here and refused
/// by both engines — and the mutation was pushed and then dropped.
#[must_use]
pub fn is_valid_mobile_hlc(raw: &str) -> bool {
    let parts: Vec<&str> = raw.split('#').collect();
    if parts.len() != 2 || parts[0].len() != 13 || !parts[0].chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    let tail: Vec<&str> = parts[1].split('@').collect();
    tail.len() == 2
        && tail[0].len() == 4
        && tail[0].chars().all(|c| c.is_ascii_digit())
        && !tail[1].is_empty()
        && tail[1].len() <= 32
        && tail[1]
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// Starts the mobile application.
///
/// The application binds the commands the window needs, so the mobile
/// surface reaches the same routes the rest of the workspace speaks to.
pub fn run() {
    tauri::Builder::default()
        .manage(MobileState)
        .invoke_handler(tauri::generate_handler![
            commands::mobile_runtime_status,
            commands::mobile_validate_hlc,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            eprintln!("the mobile application could not be started: {err}");
        });
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::is_valid_mobile_hlc;

    /// The mobile accepts the clocks the engines of the protocol accept.
    ///
    /// The device id used to be checked for its length only, so a clock
    /// with a space or a mark in the device id was accepted here and
    /// refused by both engines — and the mutation was pushed and then
    /// dropped.
    #[test]
    fn accepts_the_clocks_the_engines_accept() {
        for good in [
            "1740000000000#0001@web",
            "1740000000000#0001@Web",
            "1740000000000#0001@device-1",
            "1740000000000#0001@device_1",
            "1740000000000#0001@0",
        ] {
            assert!(is_valid_mobile_hlc(good), "the clock '{good}' is accepted");
        }
    }

    /// The mobile refuses the clocks the engines of the protocol refuse.
    #[test]
    fn refuses_the_clocks_the_engines_refuse() {
        for bad in [
            "1740000000000#0001@web space",
            "1740000000000#0001@web!",
            "1740000000000#0001@web@example",
            "1740000000000#0001@",
            "1740000000000#001@web",
            "1740000000000#00001@web",
            "17400000000000#0001@web",
            "not-an-hlc",
        ] {
            assert!(!is_valid_mobile_hlc(bad), "the clock '{bad}' is refused");
        }
    }
}
