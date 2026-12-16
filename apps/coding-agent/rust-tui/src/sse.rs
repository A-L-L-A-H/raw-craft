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
            let stream_url = match token {
                Some(token) => format!(
                    "{}/agent/stream?access_token={}",
                    edge_url.trim_end_matches('/'),
                    token.trim()
                ),
                None => format!("{}/agent/stream", edge_url.trim_end_matches('/')),
            };
            match client.get(&stream_url).send().await {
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
                    let _ = tx
                        .send(SseMessage::Disconnected(format!("SSE offline: {err}")))
                        .await;
                }
            }
            tokio::time::sleep(Duration::from_secs(3)).await;
        }
    });

    rx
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
    let clipped: String = raw_json.chars().take(72).collect();
    format!("{event_name}: {clipped}")
}
