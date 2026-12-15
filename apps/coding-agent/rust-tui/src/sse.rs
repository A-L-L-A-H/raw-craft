use serde_json::Value;
use std::time::Duration;
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
pub(crate) enum SseMessage {
    Connected,
    ForgeEvent { event_type: String, summary: String },
    Disconnected(String),
}

/// Spawns a non-blocking Tokio task that consumes `/api/control-plane/agent/stream`
/// using chunked HTTP reads and forwards parsed SSE frames over a bounded channel.
pub(crate) fn spawn_sse_listener(edge_url: &str) -> mpsc::Receiver<SseMessage> {
    let (tx, rx) = mpsc::channel(64);
    let stream_url = format!("{}/agent/stream", edge_url.trim_end_matches('/'));

    tokio::spawn(async move {
        // The client waits for the gateway to be reached, but not for
        // the stream to end — a stream that stays open is the point of
        // it.
        let client = reqwest::Client::builder()
            .connect_timeout(std::time::Duration::from_secs(5))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        loop {
            match client.get(&stream_url).send().await {
                Ok(mut resp) if resp.status().is_success() => {
                    let _ = tx.send(SseMessage::Connected).await;
                    let mut buf = String::new();
                    let mut current_event = String::from("message");

                    while let Ok(Some(chunk)) = resp.chunk().await {
                        let text = String::from_utf8_lossy(&chunk);
                        buf.push_str(&text);

                        while let Some(pos) = buf.find('\n') {
                            let line = buf[..pos].trim_end_matches('\r').to_string();
                            buf.drain(..=pos);

                            if let Some(ev) = line.strip_prefix("event:") {
                                current_event = ev.trim().to_string();
                            } else if let Some(data_raw) = line.strip_prefix("data:") {
                                let payload = data_raw.trim();
                                let summary = summarize_sse_payload(&current_event, payload);
                                let _ = tx
                                    .send(SseMessage::ForgeEvent {
                                        event_type: current_event.clone(),
                                        summary,
                                    })
                                    .await;
                            }
                        }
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
