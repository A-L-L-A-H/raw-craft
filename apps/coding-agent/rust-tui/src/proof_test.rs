//! The proof that the token of the caller never reaches the screen.
//!
//! The interface watches the agent — and the token of the caller travels
//! in the address of the stream. So the error of the client holds the
//! whole address — and the address holds the token.
//!
//! It used to be shown as it was: the feed of the interface showed the
//! error of the client, and the error held the whole address of the
//! stream — and the address held the token of the caller.
//!
//! This test runs the real listener against a real address that nothing
//! answers on, with a real token, and reads the feed of the interface
//! that comes out of it.

// The proof is a test — so the rules of the tests hold here.
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use crate::app::AgentTuiState;
use crate::sse::spawn_sse_listener;
use std::sync::{Arc, RwLock};

/// The token of the caller that the proof watches for.
const THE_TOKEN: &str = "at_REAL_SESSION_TOKEN_abc123";

/// The port that nothing answers on.
///
/// The listener is given an address of a machine that is not there — so
/// the request fails, and the error of the client holds the address of
/// the stream, and the address holds the token.
const A_DEAD_PORT: u16 = 1;

/// The feed of the interface, with a gateway that cannot be reached.
#[tokio::test]
async fn the_feed_of_the_interface_holds_no_token() {
    let brain_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .join("brain");

    // The log of the interface, on a path of its own — so the detail of
    // the failure can be read after the run.
    let log_path = std::env::temp_dir().join(format!(
        "craft-tui-proof-{}-{:?}.log",
        std::process::id(),
        std::thread::current().id()
    ));
    let _ = std::fs::remove_file(&log_path);
    std::env::set_var("CRAFT_TUI_LOG", &log_path);

    // The interface, as it is at the start of a run.
    let mut state = AgentTuiState::new(&brain_dir).expect("the interface starts");

    // The token the interface signed in with.
    let token = Arc::new(RwLock::new(Some(THE_TOKEN.to_string())));

    // The listener of the stream, against an address that answers
    // nothing.
    let edge_url = format!("http://127.0.0.1:{A_DEAD_PORT}/api/control-plane");
    let mut rx = spawn_sse_listener(&edge_url, token);

    // The first thing the listener says is that the gateway could not
    // be reached.
    let message = tokio::time::timeout(std::time::Duration::from_secs(20), rx.recv())
        .await
        .expect("the listener answers")
        .expect("the listener sends a message");

    let reason = match message {
        crate::sse::SseMessage::Disconnected(reason) => reason,
        other => panic!("the listener says that the stream is closed: {other:?}"),
    };

    // The message goes into the feed of the interface — and it is the
    // feed that is drawn on the screen.
    let (status_tx, _status_rx) = tokio::sync::mpsc::channel(8);
    state.ingest_sse_message(
        crate::sse::SseMessage::Disconnected(reason.clone()),
        &status_tx,
    );

    // The feed of the interface, as it is drawn.
    let feed = state.tool_feed.join("\n");
    let screen = format!("{feed}\n{}", state.status_line);

    // The log of the interface, as it is written down.
    let written = std::fs::read_to_string(&log_path).unwrap_or_default();

    println!("=== THE FEED OF THE INTERFACE ===");
    for line in &state.tool_feed {
        println!("  {line}");
    }
    println!("=== THE STATUS LINE ===");
    println!("  {}", state.status_line);
    println!("=== THE LOG OF THE INTERFACE ===");
    for line in written.lines() {
        println!("  {line}");
    }
    println!("=== END ===");

    // The token is not on the screen.
    assert!(
        !screen.contains(THE_TOKEN),
        "the token of the caller is not on the screen: {screen}"
    );
    assert!(
        !screen.contains("access_token"),
        "the screen names no field of a secret: {screen}"
    );

    // And the token is not in the log either.
    assert!(
        !written.contains(THE_TOKEN),
        "the token of the caller is not in the log: {written}"
    );
    // The name of the field is kept — so the failure can be read — and
    // the value of it is not.
    assert!(
        written.contains("access_token="),
        "the log keeps the name of the field: {written}"
    );
    assert!(
        written.contains("access_token=REDACTED"),
        "the log holds the place of the secret and not the secret: {written}"
    );

    // And the message says what happened.
    assert!(
        reason.contains("the gateway could not be reached"),
        "the message of the failure says what happened: {reason}"
    );
    assert!(
        !reason.contains("error sending request"),
        "the message of the failure is not the error of the client: {reason}"
    );

    std::env::remove_var("CRAFT_TUI_LOG");
    let _ = std::fs::remove_file(&log_path);
}
