use crate::auth::redact_secrets;
use serde_json::Value;
use std::sync::{Arc, RwLock};
use std::time::Duration;
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
pub(crate) enum SseMessage {
    Connected,
    ForgeEvent { event_type: String, summary: String },
    Disconnected(String),
}

/// The token the listener names the caller with.
///
/// The interface signs in while it is running — so the token is not there
/// when the listener begins, and it is there a moment later. So the
/// listener reads it every time it opens the stream, and it opens the
/// stream again when the stream it had was refused.
pub(crate) type SharedAccessToken = Arc<RwLock<Option<String>>>;

/// What the interface is told when the gateway cannot be reached.
///
/// The error of the client holds the whole address of the stream — and
/// the address holds the token of the caller. So the error of the client
/// is never shown as it is: the interface is told that the gateway could
/// not be reached, and the detail is written down with the secret taken
/// out of it.
pub(crate) const GATEWAY_UNREACHABLE: &str = "SSE offline: the gateway could not be reached";
/// Spawns a non-blocking Tokio task that consumes `/api/control-plane/agent/stream`
/// using chunked HTTP reads and forwards parsed SSE frames over a bounded channel.
///
/// The token of the caller travels in the address of the stream, the way
/// it travels in the address of the authorization of the OAuth flow — a
/// stream is opened by a client that may be a browser, and a browser
/// sends no header of its own.
///
/// It used to travel nowhere — so the stream was refused, and the panel
/// of the live stream never showed a thing.
pub(crate) fn spawn_sse_listener(
    edge_url: &str,
    access_token: SharedAccessToken,
) -> mpsc::Receiver<SseMessage> {
    let (tx, rx) = mpsc::channel(64);
    let edge_url = edge_url.to_string();

    tokio::spawn(async move {
        // The client waits for the gateway to be reached, but not for
        // the stream to end — a stream that stays open is the point of
        // it.
        let client = reqwest::Client::builder()
            .connect_timeout(std::time::Duration::from_secs(5))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        // The identifier of the last frame that was read.
        //
        // It is asked of the gateway when the stream is opened again —
        // so the gateway sends the changes that happened while the
        // stream was down. It was never asked — so every change that
        // happened while the terminal was not listening was lost to it,
        // for ever.
        let mut last_event_id: Option<String> = None;

        loop {
            // The address is built every time — so the token the
            // interface signed in with is the token the stream is opened
            // with, and a stream that was refused before the sign-in is
            // opened again after it.
            let token = access_token
                .read()
                .ok()
                .and_then(|held| held.clone())
                .filter(|token| !token.trim().is_empty());
            let mut request = client.get(&{
                let base = edge_url.trim_end_matches('/');
                match token {
                    Some(token) => format!("{base}/agent/stream?access_token={}", token.trim()),
                    None => format!("{base}/agent/stream"),
                }
            });
            // The stream is opened where it left off.
            //
            // The gateway knows how to resume — it reads the cursor of
            // the address and the header of the last event. The
            // identifier of the last frame was thrown away, so the
            // stream always began from the beginning, and the changes
            // that happened while the terminal was not listening were
            // lost to it.
            if let Some(cursor) = last_event_id.as_deref() {
                if !cursor.trim().is_empty() {
                    request = request.header("Last-Event-ID", cursor);
                }
            }
            match request.send().await {
                Ok(mut resp) if resp.status().is_success() => {
                    let _ = tx.send(SseMessage::Connected).await;
                    let mut buf = String::new();
                    let mut current_event = String::from("message");
                    // The lines of the data of the frame that is being read.
                    //
                    // A frame whose data is spread over several lines is
                    // one frame, and the lines are joined with a newline.
                    // Every line used to be a frame of its own — so the
                    // data of the frame was torn into pieces, and the
                    // summary that was shown was of a piece of it.
                    let mut data_lines: Vec<String> = Vec::new();

                    while let Ok(Some(chunk)) = resp.chunk().await {
                        let text = String::from_utf8_lossy(&chunk);
                        buf.push_str(&text);

                        while let Some(pos) = buf.find('\n') {
                            let line = buf[..pos].trim_end_matches('\r').to_string();
                            buf.drain(..=pos);

                            if let Some(ev) = line.strip_prefix("event:") {
                                current_event = ev.trim().to_string();
                            } else if let Some(id) = line.strip_prefix("id:") {
                                // The identifier of the frame is the
                                // cursor the stream is opened at again.
                                let cursor = id.trim().to_string();
                                if !cursor.is_empty() {
                                    last_event_id = Some(cursor);
                                }
                            } else if let Some(data_raw) = line.strip_prefix("data:") {
                                data_lines.push(data_raw.trim().to_string());
                            } else if line.is_empty() && !data_lines.is_empty() {
                                // The frame ends at the empty line.
                                let payload = data_lines.join("\n");
                                data_lines.clear();
                                let summary = summarize_sse_payload(&current_event, &payload);
                                let _ = tx
                                    .send(SseMessage::ForgeEvent {
                                        event_type: current_event.clone(),
                                        summary,
                                    })
                                    .await;
                            }
                        }
                    }

                    // What is left is the last frame of a stream that
                    // ended without the empty line that ends a frame.
                    //
                    // It used to be dropped — so the last change of the
                    // workspace was never told to the interface.
                    if !data_lines.is_empty() {
                        let payload = data_lines.join("\n");
                        let summary = summarize_sse_payload(&current_event, &payload);
                        let _ = tx
                            .send(SseMessage::ForgeEvent {
                                event_type: current_event.clone(),
                                summary,
                            })
                            .await;
                    }
                    let _ = tx
                        .send(SseMessage::Disconnected(
                            "SSE stream closed; reconnecting".to_string(),
                        ))
                        .await;
                }
                Ok(resp) => {
                    let _ = tx
                        .send(SseMessage::Disconnected(format!(
                            "SSE HTTP {}",
                            resp.status()
                        )))
                        .await;
                }
                Err(err) => {
                    // The error of the client holds the whole address of
                    // the stream — and the address holds the token of the
                    // caller. So the interface is told that the gateway
                    // could not be reached, and the detail is written
                    // down with the secret taken out of it.
                    //
                    // The error used to be shown as it was — so the
                    // token was on the screen of the interface.
                    let detail = redact_the_address(&err.to_string());
                    crate::auth::log_redacted("sse", &detail);
                    let _ = tx
                        .send(SseMessage::Disconnected(GATEWAY_UNREACHABLE.to_string()))
                        .await;
                }
            }
            tokio::time::sleep(Duration::from_secs(3)).await;
        }
    });

    rx
}

/// Removes the token of the caller from an address.
///
/// The address of the stream holds the token of the caller — and the
/// address travels in the error of the client and in the log of the
/// gateway. So the address is put through this before it is written
/// down anywhere.
#[must_use]
pub(crate) fn redact_the_address(address: &str) -> String {
    redact_secrets(address)
}

fn summarize_sse_payload(event_name: &str, raw_json: &str) -> String {
    if let Ok(val) = serde_json::from_str::<Value>(raw_json) {
        if let Some(ev_type) = val.get("type").and_then(Value::as_str) {
            let sid = val.get("sessionId").and_then(Value::as_str).unwrap_or("-");
            return format!("{ev_type} [{sid}]");
        }
        if let Some(status) = val.get("status").and_then(Value::as_str) {
            return format!("{event_name}: {status}");
        }
    }
    // The summary of a frame that says nothing else is the frame itself.
    //
    // It was put on the screen as it was — and the frame carries the
    // values of the records of the workspace, so a secret in a record
    // was shown on the screen of the terminal, and written into the
    // scrollback of it. So the summary goes through the same taking out
    // of secrets that every other path of the interface uses.
    let clipped: String = redact_secrets(raw_json).chars().take(72).collect();
    format!("{event_name}: {clipped}")
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The token of the caller is not in the message of the failure.
    ///
    /// The error of the client holds the whole address of the stream —
    /// and the address holds the token. So the error was shown as it
    /// was, and the token was on the screen of the interface.
    #[test]
    fn the_token_of_the_caller_is_not_in_the_message_of_the_failure() {
        let message = GATEWAY_UNREACHABLE;
        assert!(
            !message.contains("access_token"),
            "the message of the failure names no field of a secret"
        );
        assert!(
            !message.contains("at_REAL_SESSION_TOKEN_abc123"),
            "the message of the failure holds no token"
        );
        assert!(
            message.contains("the gateway could not be reached"),
            "the message of the failure says what happened"
        );
    }

    /// The stream is opened where it left off.
    ///
    /// The gateway knows how to resume — it reads the cursor of the
    /// address and the header of the last event. The identifier of the
    /// last frame was thrown away, so the stream always began from the
    /// beginning, and every change that happened while the terminal was
    /// not listening was lost to it, for ever.
    #[tokio::test]
    async fn the_stream_is_opened_where_it_left_off() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        use std::sync::Arc;
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        use tokio::net::TcpListener;

        // The gateway of the test — it answers the first request with a
        // frame that carries an identifier, and then it closes the
        // stream — so the listener opens it again.
        let seen = Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let requests = Arc::new(AtomicUsize::new(0));

        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("the port is taken");
        let address = listener.local_addr().expect("the address is known");

        let seen_for_server = Arc::clone(&seen);
        let requests_for_server = Arc::clone(&requests);
        tokio::spawn(async move {
            loop {
                let Ok((mut stream, _)) = listener.accept().await else {
                    break;
                };
                let count = requests_for_server.fetch_add(1, Ordering::SeqCst) + 1;

                let mut buffer = [0u8; 4096];
                let read = stream.read(&mut buffer).await.unwrap_or(0);
                let request = String::from_utf8_lossy(&buffer[..read]).to_string();
                seen_for_server
                    .lock()
                    .expect("the lock is taken")
                    .push(request);

                // The answer of the gateway — with the headers of it,
                // so the client of it reads it as an answer and not as
                // a broken connection.
                let _ = stream
                    .write_all(
                        b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nTransfer-Encoding: chunked\r\n\r\n",
                    )
                    .await;

                if count == 1 {
                    // The frame — in a chunk of its own, the way a
                    // gateway sends it.
                    let body = b"event: sync.delta\nid: 42\ndata: {\"a\":1}\n\n";
                    let _ = stream
                        .write_all(format!("{:x}\r\n", body.len()).as_bytes())
                        .await;
                    let _ = stream.write_all(body).await;
                    let _ = stream.write_all(b"\r\n").await;
                    let _ = stream.flush().await;
                    // The connection is closed — so the listener sees the
                    // end of the stream and opens it again.
                    drop(stream);
                    continue;
                }
                let _ = stream.flush().await;
            }
        });

        let token: SharedAccessToken = Arc::new(RwLock::new(None));
        let mut rx = spawn_sse_listener(&format!("http://{address}"), Arc::clone(&token));

        // The first frame arrives, and it carries the identifier.
        let mut saw_the_frame = false;
        for _ in 0..8 {
            match tokio::time::timeout(std::time::Duration::from_secs(5), rx.recv()).await {
                Ok(Some(SseMessage::ForgeEvent { .. })) => {
                    saw_the_frame = true;
                    break;
                }
                // Another kind of message — the stream is connected, or
                // it was refused. The frame is what the gate looks for.
                Ok(Some(_)) => {}
                Ok(None) | Err(_) => break,
            }
        }
        assert!(saw_the_frame, "the frame of the stream arrived");

        // And the stream is opened again — with the cursor of the frame
        // that was read.
        let mut saw_the_cursor = false;
        for _ in 0..40 {
            let requests_seen = requests.load(Ordering::SeqCst);
            if requests_seen >= 2 {
                let held = seen.lock().expect("the lock is taken").clone();
                let second = held.get(1).cloned().unwrap_or_default();
                if second.to_lowercase().contains("last-event-id: 42") {
                    saw_the_cursor = true;
                    break;
                }
            }
            tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        }

        assert!(
            saw_the_cursor,
            "the stream was opened again with the cursor of the last frame — so the changes that happened while the terminal was not listening are not lost"
        );
    }

    /// A secret in a frame of the stream does not reach the screen.
    ///
    /// The summary of a frame that says nothing else is the frame
    /// itself — and the frame carries the values of the records of the
    /// workspace. So a secret that was in a record was put on the screen
    /// of the terminal, and written into the scrollback of it.
    #[test]
    fn a_secret_in_a_frame_does_not_reach_the_screen() {
        let frame = r#"{"count":1,"values":{"title":"the deployment key is api_key=the-value-that-must-not-be-shown please rotate"}}"#;
        let summary = summarize_sse_payload("sync.delta", frame);

        assert!(
            !summary.contains("the-value-that-must-not-be-shown"),
            "the secret is not on the screen: {summary}"
        );
        assert!(
            summary.contains("REDACTED"),
            "and the place of it says that it was taken out: {summary}"
        );
    }

    /// A secret in a frame that is not JSON does not reach the screen.
    ///
    /// The frame of a plane that does not answer in JSON is shown as it
    /// is — so the path of the taking out of secrets has to cover it too.
    #[test]
    fn a_secret_in_a_frame_that_is_not_json_does_not_reach_the_screen() {
        let frame = "the upstream said: api_key=the-value-that-must-not-be-shown";
        let summary = summarize_sse_payload("forge.event", frame);

        assert!(
            !summary.contains("the-value-that-must-not-be-shown"),
            "the secret is not on the screen: {summary}"
        );
    }

    /// The token of the caller is taken out of an address.
    ///
    /// The address travels in the error of the client — and the error
    /// was written down with the whole of it.
    #[test]
    fn the_token_of_the_caller_is_taken_out_of_an_address() {
        let address = "http://127.0.0.1:3000/api/control-plane/agent/stream?access_token=at_REAL_SESSION_TOKEN_abc123";
        let redacted = redact_the_address(address);

        assert!(
            !redacted.contains("at_REAL_SESSION_TOKEN_abc123"),
            "the token is not in the address any more: {redacted}"
        );
        assert!(
            redacted.contains("access_token="),
            "the name of the field is still there: {redacted}"
        );
        assert!(
            redacted.contains("/agent/stream"),
            "the address itself is still there: {redacted}"
        );
    }

    /// The summary of a frame holds no secret.
    ///
    /// The summary is shown on the screen of the interface.
    #[test]
    fn the_summary_of_a_frame_holds_no_secret() {
        let summary = summarize_sse_payload(
            "message",
            r#"{"type":"session","access_token":"at_REAL_SESSION_TOKEN_abc123"}"#,
        );
        assert!(
            !summary.contains("at_REAL_SESSION_TOKEN_abc123"),
            "the summary holds no token: {summary}"
        );
    }
}
