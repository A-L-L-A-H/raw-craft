use crate::auth::{
    build_otlp_payload, random_hex_id, CraftAccessToken, CraftAuthorizationCode, CraftSpanRecord,
    PkcePair,
};
use crate::sse::SseMessage;
use craft_brain_core::{
    graph_cycles, load_brain_graph, load_brain_index, ready_queue_tasks, search_brain_tasks,
    BrainGraphDocument, BrainIndexDocument, BrainTaskQuery,
};
use craft_contracts::{load_forge_loom_contract, load_schema_version};
use serde_json::{json, Value};
use std::path::Path;
use std::time::{Duration, Instant};
use tokio::sync::mpsc;

/// How long the TUI waits for the gateway to answer.
///
/// The client used to wait for ever, so a gateway that was down left the
/// window hanging with no answer and no way of knowing that it was
/// waiting.
const GATEWAY_TIMEOUT: Duration = Duration::from_secs(30);

/// Puts the token of the caller on the request, when there is one.
///
/// The request goes without it when the caller has not signed in — and
/// the gateway answers that it does not know the caller. That is the
/// honest answer: a request without a token is a request of nobody.
fn authorized(
    request: reqwest::RequestBuilder,
    token: Option<&str>,
) -> reqwest::RequestBuilder {
    match token {
        Some(value) if !value.trim().is_empty() => request.bearer_auth(value),
        _ => request,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum TuiTab {
    BrainAndPipeline,
    StagedDiff,
    McpAndSkills,
    PolicyAndLiveSse,
}

impl TuiTab {
    pub(crate) const ALL: [TuiTab; 4] = [
        TuiTab::BrainAndPipeline,
        TuiTab::StagedDiff,
        TuiTab::McpAndSkills,
        TuiTab::PolicyAndLiveSse,
    ];

    pub(crate) fn title(self) -> &'static str {
        match self {
            TuiTab::BrainAndPipeline => "1. Brain & Pipeline",
            TuiTab::StagedDiff => "2. Batches & Diff HITL",
            TuiTab::McpAndSkills => "3. Cartridges & MCP",
            TuiTab::PolicyAndLiveSse => "4. Policy & Live SSE",
        }
    }

    pub(crate) fn next(self) -> Self {
        match self {
            TuiTab::BrainAndPipeline => TuiTab::StagedDiff,
            TuiTab::StagedDiff => TuiTab::McpAndSkills,
            TuiTab::McpAndSkills => TuiTab::PolicyAndLiveSse,
            TuiTab::PolicyAndLiveSse => TuiTab::BrainAndPipeline,
        }
    }
}

pub(crate) struct SubAgentSummary {
    pub(crate) role: &'static str,
    pub(crate) mode: &'static str,
    pub(crate) tools: &'static str,
    pub(crate) status: String,
}

/// The token the interface holds, and where it came from.
#[derive(Debug, Clone, Default)]
pub(crate) struct SessionAuth {
    /// The token, when the interface has one.
    pub(crate) access_token: Option<String>,
    /// Where the token came from, so the operator can tell a signed-in
    /// interface from one that was handed a token.
    pub(crate) source: &'static str,
    /// When the token stops being valid.
    pub(crate) expires_at_ms: Option<u64>,
}

impl SessionAuth {
    /// The token, if there is one.
    ///
    /// A token that has expired is not returned, so a request is never made
    /// with a token the server would refuse.
    pub(crate) fn token(&self) -> Option<&str> {
        self.access_token
            .as_deref()
            .filter(|t| !t.is_empty())
            .filter(|_| self.is_valid())
    }

    /// Whether the token is still within its lifetime.
    pub(crate) fn is_valid(&self) -> bool {
        let Some(expires_at_ms) = self.expires_at_ms else {
            // A token from the environment says nothing about its lifetime,
            // so it is used until the server refuses it.
            return true;
        };
        let now_ms = u64::try_from(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_millis()),
        )
        .unwrap_or(0);
        now_ms < expires_at_ms
    }
}

/// The search of the tasks.
///
/// The search has three states, and the state says what the list is read
/// by: no search at all, a search that is being written, and a search that
/// was applied.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum BrainSearch {
    /// No search. Every task is shown.
    Closed,
    /// A search that is being written.
    Typing(String),
    /// A search that was applied. The tasks that match it are shown.
    Applied(String),
}

impl BrainSearch {
    /// The text of the search, if there is one.
    pub(crate) fn text(&self) -> &str {
        match self {
            Self::Closed => "",
            Self::Typing(q) | Self::Applied(q) => q.as_str(),
        }
    }
}

pub(crate) struct AgentTuiState {
    pub(crate) active_tab: TuiTab,
    pub(crate) index: BrainIndexDocument,
    /// The compiled graph of the brain.
    ///
    /// The interface read the index alone, so the cycles of the graph and
    /// the queue of what is ready to be worked on were never shown, even
    /// though the crate that reads them was written for it.
    pub(crate) graph: BrainGraphDocument,
    /// The search of the tasks.
    pub(crate) brain_search: BrainSearch,
    pub(crate) selected_task: usize,
    pub(crate) edge_url: String,
    pub(crate) status_line: String,
    pub(crate) contract_checksum: String,
    pub(crate) contract_version: String,
    pub(crate) sse_connected: bool,
    /// The spans the interface recorded. The count is the length of this,
    /// so it says what was sent rather than what was hoped.
    pub(crate) spans: Vec<CraftSpanRecord>,
    /// The token the interface holds.
    pub(crate) auth: SessionAuth,
    /// The token the listener of the stream names the caller with.
    ///
    /// The interface signs in while it is running — so the token is not
    /// there when the listener begins, and it is there a moment later.
    /// So the listener reads it from here every time it opens the stream.
    pub(crate) stream_token: crate::sse::SharedAccessToken,
    pub(crate) sub_agents: Vec<SubAgentSummary>,
    pub(crate) staged_patches: Vec<Value>,
    pub(crate) selected_patch: usize,
    pub(crate) patch_batches: Vec<Value>,
    pub(crate) selected_batch: usize,
    pub(crate) recent_pipelines: Vec<Value>,
    pub(crate) mcp_servers: Vec<Value>,
    pub(crate) skills: Vec<Value>,
    pub(crate) cartridge_catalog: Vec<Value>,
    pub(crate) selected_cartridge: usize,
    pub(crate) last_exported_seal: Option<String>,
    pub(crate) policy_summary: String,
    pub(crate) doctor_summary: String,
    pub(crate) tool_feed: Vec<String>,
    pub(crate) prompt_modal_open: bool,
    pub(crate) prompt_input: String,
    pub(crate) prompt_provider: &'static str,
    pub(crate) prompt_is_pipeline: bool,
}

impl AgentTuiState {
    pub(crate) fn new(brain_dir: &Path) -> Result<Self, Box<dyn std::error::Error>> {
        let index = load_brain_index(brain_dir)?;
        // The graph is read beside the index. A workspace that has no graph
        // yet is not a broken one, so the interface carries on without it.
        let graph = load_brain_graph(brain_dir).unwrap_or_else(|_| BrainGraphDocument {
            version: "unknown".to_string(),
            nodes: Vec::new(),
            edges: Vec::new(),
            cycles: Vec::new(),
            ready_queue: Vec::new(),
        });
        let contract_checksum =
            load_schema_version().map_or_else(|_| "unknown".to_string(), |v| v.master_checksum);
        let contract_version =
            load_forge_loom_contract().map_or_else(|_| "4.1.0".to_string(), |c| c.version);
        let edge_url = std::env::var("CRAFT_EDGE_URL")
            .unwrap_or_else(|_| "http://localhost:3000/api/control-plane".to_string());

        // A token that was placed in the environment is taken, but the
        // interface can also sign in for itself with the authorization code
        // flow and PKCE.
        let auth = match std::env::var("CRAFT_OIDC_ACCESS_TOKEN") {
            Ok(token) if !token.trim().is_empty() => SessionAuth {
                access_token: Some(token.trim().to_string()),
                source: "environment",
                expires_at_ms: None,
            },
            _ => SessionAuth::default(),
        };

        // The listener of the stream names the caller with the token the
        // interface holds — so it is told about the token the moment it
        // is there, and it is told again when the token changes.
        let stream_token: crate::sse::SharedAccessToken =
            std::sync::Arc::new(std::sync::RwLock::new(auth.access_token.clone()));

        Ok(Self {
            active_tab: TuiTab::BrainAndPipeline,
            index,
            graph,
            brain_search: BrainSearch::Closed,
            selected_task: 0,
            edge_url,
            status_line: "[1-4/Tab] Views · [n] Prompt · [/] Search · [g] Ready queue · [c] Cycles · [a/x/r] Patch · [b/A/X/R] Batch · [c/i/e] Cartridges · [u] Resume · [d] Doctor · [s] Sign in · [q] Quit".to_string(),
            contract_checksum,
            contract_version,
            sse_connected: false,
            spans: Vec::new(),
            auth,
            stream_token,
            sub_agents: vec![
                SubAgentSummary {
                    role: "architect",
                    mode: "READ-ONLY",
                    tools: "list_files, read_file, grep, brain_dag",
                    status: "IDLE".to_string(),
                },
                SubAgentSummary {
                    role: "coder",
                    mode: "STAGED-DIFF",
                    tools: "read_file, propose_edit, propose_batch_edits (HITL)",
                    status: "IDLE".to_string(),
                },
                SubAgentSummary {
                    role: "reviewer",
                    mode: "AUDIT",
                    tools: "read_file, grep, boundaries, git_diff",
                    status: "IDLE".to_string(),
                },
                SubAgentSummary {
                    role: "verifier",
                    mode: "GATES",
                    tools: "lint, boundaries, brain_verify, tests",
                    status: "READY".to_string(),
                },
            ],
            staged_patches: Vec::new(),
            selected_patch: 0,
            patch_batches: Vec::new(),
            selected_batch: 0,
            recent_pipelines: Vec::new(),
            mcp_servers: Vec::new(),
            skills: Vec::new(),
            cartridge_catalog: Vec::new(),
            selected_cartridge: 0,
            last_exported_seal: None,
            policy_summary: "maxDiff=180 autoRollback=true".to_string(),
            doctor_summary: "Press [d] to run 8-pillar Polyglot Monorepo Doctor".to_string(),
            tool_feed: vec![
                "forge-loom: Modular Ratatui TUI v2 ready (Atomic Batches + Cartridge Marketplace parity)".to_string(),
                "hitl: propose_edit & propose_batch_edits stage unified diffs before disk write".to_string(),
            ],
            prompt_modal_open: false,
            prompt_input: String::new(),
            prompt_provider: "gemini",
            prompt_is_pipeline: true,
        })
    }

    pub(crate) fn push_feed(&mut self, msg: String) {
        self.tool_feed.insert(0, msg);
        if self.tool_feed.len() > 24 {
            self.tool_feed.truncate(24);
        }
    }

    /// Takes a message of the stream and answers it.
    ///
    /// The state of the agent is asked for in a task of its own — so the
    /// loop of the drawing is never held up by the answer of the gateway.
    pub(crate) fn ingest_sse_message(
        &mut self,
        msg: SseMessage,
        status_tx: &mpsc::Sender<AgentStatusUpdate>,
    ) {
        match msg {
            SseMessage::Connected => {
                self.sse_connected = true;
                self.push_feed("sse: connected to /api/control-plane/agent/stream".to_string());
                self.request_agent_status(status_tx);
            }
            SseMessage::ForgeEvent {
                event_type,
                summary,
            } => {
                self.push_feed(format!("sse[{event_type}]: {summary}"));
                if summary.contains("completed")
                    || summary.contains("patch.")
                    || summary.contains("batch.")
                    || summary.contains("pipeline.")
                {
                    self.request_agent_status(status_tx);
                }
            }
            SseMessage::Disconnected(reason) => {
                self.sse_connected = false;
                self.push_feed(reason);
            }
        }
    }

    /// Asks the gateway for the state of the agent, and the answer is
    /// taken out of the channel when it is there.
    ///
    /// The request is made in a task of its own.
    ///
    /// It used to be made in the loop of the drawing — so a gateway that
    /// was slow or down left the interface frozen for as long as the
    /// request waited, with no key to press and nothing to draw. And
    /// every change of the stream asked again, so every change froze the
    /// interface once more.
    pub(crate) fn request_agent_status(&self, tx: &mpsc::Sender<AgentStatusUpdate>) {
        let base = self.edge_url.trim_end_matches('/').to_string();
        let token = self.auth.token().map(|value| value.to_string());
        let tx = tx.clone();
        tokio::spawn(async move {
            let update = fetch_agent_status(&base, token.as_deref()).await;
            let _ = tx.send(update).await;
        });
    }

    /// Takes the answer of the gateway out of the channel, when it is
    /// there.
    pub(crate) fn apply_agent_status(&mut self, update: AgentStatusUpdate) {
        if !update.status_line.is_empty() {
            self.status_line = update.status_line;
            self.sse_connected = update.sse_connected;
        }
        if let Some(patches) = update.staged_patches {
            self.staged_patches = patches;
            if !self.staged_patches.is_empty() && self.selected_patch >= self.staged_patches.len() {
                self.selected_patch = 0;
            }
        }
        if let Some(batches) = update.patch_batches {
            self.patch_batches = batches;
            if !self.patch_batches.is_empty() && self.selected_batch >= self.patch_batches.len() {
                self.selected_batch = 0;
            }
        }
        if let Some(pipes) = update.recent_pipelines {
            self.recent_pipelines = pipes;
        }
        if let Some(mcps) = update.mcp_servers {
            self.mcp_servers = mcps;
        }
        if let Some(skills) = update.skills {
            self.skills = skills;
        }
        if let Some(catalog) = update.cartridge_catalog {
            self.cartridge_catalog = catalog;
            if !self.cartridge_catalog.is_empty()
                && self.selected_cartridge >= self.cartridge_catalog.len()
            {
                self.selected_cartridge = 0;
            }
        }
        if let Some(policy) = update.policy_summary {
            self.policy_summary = policy;
        }
    }

    /// Asks the gateway for the state of the agent, and waits for it.
    ///
    /// It is used where the state is asked for once, and not from the
    /// loop of the drawing.
    pub(crate) async fn refresh_agent_status(&mut self) {
        let base = self.edge_url.trim_end_matches('/').to_string();
        let token = self.auth.token().map(|value| value.to_string());
        let update = fetch_agent_status(&base, token.as_deref()).await;
        self.apply_agent_status(update);
    }
}

/// What the gateway answered about the state of the agent.
#[derive(Debug, Clone, Default)]
pub(crate) struct AgentStatusUpdate {
    pub(crate) status_line: String,
    pub(crate) sse_connected: bool,
    pub(crate) staged_patches: Option<Vec<Value>>,
    pub(crate) patch_batches: Option<Vec<Value>>,
    pub(crate) recent_pipelines: Option<Vec<Value>>,
    pub(crate) mcp_servers: Option<Vec<Value>>,
    pub(crate) skills: Option<Vec<Value>>,
    pub(crate) cartridge_catalog: Option<Vec<Value>>,
    pub(crate) policy_summary: Option<String>,
}

/// Asks the gateway for the state of the agent.
///
/// The token of the caller goes with the request — the gateway refuses
/// the state of the agent of a caller it does not know. So the panel of
/// the live state showed "refused (401)" to a person who had signed in
/// successfully, and the cartridges could not be exported.
async fn fetch_agent_status(base: &str, token: Option<&str>) -> AgentStatusUpdate {
    let mut update = AgentStatusUpdate::default();
    let client = reqwest::Client::builder()
        .timeout(GATEWAY_TIMEOUT)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let status_url = format!("{base}/agent/status");
    match authorized(client.get(status_url), token).send().await {
        Ok(res) if !res.status().is_success() => {
            // The answer was refused, and it is said so.
            //
            // The lists were left as they were — so the interface
            // showed nothing, which is the same as a workspace that has
            // nothing waiting. So a person who was not let in was told
            // that nothing was pending.
            let status = res.status();
            update.sse_connected = false;
            update.status_line = format!("Agent status refused ({status})");
        }
        Ok(res) => {
            if let Ok(body) = res.json::<Value>().await {
                update.staged_patches =
                    body.get("stagedPatches").and_then(Value::as_array).cloned();
                update.patch_batches = body.get("patchBatches").and_then(Value::as_array).cloned();
                update.recent_pipelines = body
                    .get("recentPipelines")
                    .and_then(Value::as_array)
                    .cloned();
                update.mcp_servers = body.get("mcpServers").and_then(Value::as_array).cloned();
                update.skills = body.get("skills").and_then(Value::as_array).cloned();
                if let Some(policy) = body.get("policy") {
                    let max_diff = policy
                        .get("maxDiffLinesPerPatch")
                        .and_then(Value::as_u64)
                        .unwrap_or(180);
                    let rollback = policy
                        .get("autoRollbackOnFail")
                        .and_then(Value::as_bool)
                        .unwrap_or(true);
                    update.policy_summary =
                        Some(format!("maxDiff={max_diff} autoRollback={rollback}"));
                }
            }
        }
        Err(err) => {
            // The gateway could not be reached, and it is said so.
            //
            // The error of the client holds the whole address of the
            // request — and the address holds the token of the caller.
            // So the error is not shown as it is: the interface is told
            // that the gateway could not be reached, and the detail is
            // written down with the secret taken out of it.
            update.sse_connected = false;
            update.status_line = crate::auth::report_failure(
                "agent-status",
                "Agent status unreachable",
                &err.to_string(),
            );
        }
    }

    // Sync offline starter cartridge marketplace catalog
    let catalog_url = format!("{base}/cartridges/catalog");
    if let Ok(res) = authorized(client.get(catalog_url), token).send().await {
        if let Ok(body) = res.json::<Value>().await {
            update.cartridge_catalog = body.get("catalog").and_then(Value::as_array).cloned();
        }
    }
    update
}

impl AgentTuiState {
    /// Signs the interface in with the authorization code flow and PKCE S256.
    ///
    /// The interface used to depend on a token somebody had placed in the
    /// environment, which expired without anybody noticing. It now asks the
    /// server for a code it can redeem itself: the verifier is kept, the
    /// challenge is shown, and the code is exchanged for a token.
    pub(crate) async fn sign_in_with_pkce(&mut self, demo_user_id: &str) {
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let pair = PkcePair::generate();
        let started = Instant::now();

        let authorize_payload = json!({
            "clientId": "craft-web-os",
            "redirectUri": "http://localhost:3000/auth/callback",
            "codeChallenge": pair.challenge,
            "codeChallengeMethod": "S256",
            "scope": "openid profile craft:role",
            "demoUserId": demo_user_id,
        });

        let authorize_url = format!("{}/oauth/authorize", self.edge_url.trim_end_matches('/'));
        let code = match client
            .post(&authorize_url)
            .json(&authorize_payload)
            .send()
            .await
        {
            Ok(res) if res.status().is_success() => {
                match res.json::<CraftAuthorizationCode>().await {
                    Ok(issued) => issued.code,
                    Err(err) => {
                        self.status_line = crate::auth::report_unreadable(
                            "oauth-authorize",
                            "Authorize response unreadable",
                            &err.to_string(),
                        );
                        return;
                    }
                }
            }
            Ok(res) => {
                let status = res.status();
                let body = res.text().await.unwrap_or_default();
                self.status_line = format!(
                    "Authorize refused ({status}): {}",
                    crate::auth::redact_secrets(&body)
                );
                return;
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "oauth-authorize",
                    "Authorize failed",
                    &err.to_string(),
                );
                return;
            }
        };

        let token_payload = json!({
            "code": code,
            "clientId": "craft-web-os",
            "redirectUri": "http://localhost:3000/auth/callback",
            "codeVerifier": pair.verifier,
        });

        let token_url = format!("{}/oauth/token", self.edge_url.trim_end_matches('/'));
        match client.post(&token_url).json(&token_payload).send().await {
            Ok(res) if res.status().is_success() => match res.json::<CraftAccessToken>().await {
                Ok(tokens) => {
                    let expires_at_ms = u64::try_from(
                        std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .map_or(0, |d| d.as_millis())
                            + u128::from(tokens.expires_in) * 1000,
                    )
                    .unwrap_or(0);
                    self.auth = SessionAuth {
                        access_token: Some(tokens.access_token.clone()),
                        source: "pkce",
                        expires_at_ms: Some(expires_at_ms),
                    };
                    // The listener of the stream is told about the token —
                    // so the stream it opens names the caller.
                    if let Ok(mut held) = self.stream_token.write() {
                        *held = Some(tokens.access_token.clone());
                    }
                    self.record_span(
                        "auth.pkce_exchange",
                        started.elapsed().as_secs_f64() * 1000.0,
                        "OK",
                    );
                    self.push_feed(format!(
                        "auth: PKCE S256 exchange succeeded (scope: {})",
                        tokens.scope
                    ));
                    self.status_line =
                        "Signed in with the authorization code flow (PKCE S256).".to_string();
                }
                Err(err) => {
                    self.status_line = crate::auth::report_unreadable(
                        "oauth-token",
                        "Token response unreadable",
                        &err.to_string(),
                    );
                }
            },
            Ok(res) => {
                let status = res.status();
                let body = res.text().await.unwrap_or_default();
                self.status_line = format!(
                    "Token exchange refused ({status}): {}",
                    crate::auth::redact_secrets(&body)
                );
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "oauth-token",
                    "Token exchange failed",
                    &err.to_string(),
                );
            }
        }
    }

    /// Records a span that really happened.
    pub(crate) fn record_span(&mut self, name: &str, duration_ms: f64, status: &str) {
        self.spans.push(CraftSpanRecord {
            trace_id: random_hex_id(16),
            span_id: random_hex_id(8),
            parent_span_id: None,
            name: name.to_string(),
            duration_ms,
            status: status.to_string(),
            attributes: std::collections::BTreeMap::from([(
                "interface".to_string(),
                "craft-coding-agent-tui".to_string(),
            )]),
        });
    }

    /// Sends the recorded spans to the collector.
    ///
    /// The count the interface showed was a constant, so it said four spans
    /// whatever happened. The spans are recorded as they happen and sent as
    /// the ones that were recorded.
    pub(crate) async fn export_spans(&mut self) {
        if self.spans.is_empty() {
            self.status_line = "No spans were recorded, so there is nothing to send.".to_string();
            return;
        }

        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let payload = build_otlp_payload("craft-coding-agent-tui", &self.spans);
        let count = self.spans.len();

        let endpoint = format!("{}/v1/traces", self.edge_url.trim_end_matches('/'));
        let mut req = client.post(&endpoint);
        if let Some(token) = self.auth.token() {
            req = req.bearer_auth(token);
        }

        match req.json(&payload).send().await {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!("telemetry: sent {count} span(s) to the collector"));
                self.status_line = format!("Exported {count} span(s) to the collector.");
                // The spans that were sent are not sent again.
                self.spans.clear();
            }
            Ok(res) => {
                let status = res.status();
                self.status_line = format!("Span export refused ({status})");
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "otel-export",
                    "Span export failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn dispatch_prompt(&mut self) {
        let trimmed = self.prompt_input.trim().to_string();
        if trimmed.is_empty() {
            self.status_line = "Prompt cannot be empty.".to_string();
            return;
        }
        self.prompt_modal_open = false;
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();

        let (endpoint, payload) = if self.prompt_is_pipeline {
            (
                format!("{}/agent/pipelines", self.edge_url.trim_end_matches('/')),
                json!({
                    "goal": trimmed,
                    "provider": self.prompt_provider,
                    "checks": ["boundaries", "brain_verify"]
                }),
            )
        } else {
            (
                format!("{}/agent/sessions", self.edge_url.trim_end_matches('/')),
                json!({
                    "prompt": trimmed,
                    "provider": self.prompt_provider
                }),
            )
        };

        let mut req = client.post(endpoint);
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.json(&payload).send().await {
            Ok(res) if res.status().is_success() => {
                let kind = if self.prompt_is_pipeline {
                    "4-stage pipeline"
                } else {
                    "session"
                };
                self.push_feed(format!(
                    "dispatch: launched {kind} via {}",
                    self.prompt_provider
                ));
                self.status_line = format!(
                    "Dispatched {kind} via {} · live updates streaming",
                    self.prompt_provider
                );
                self.prompt_input.clear();
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                let status = res.status();
                let body = res.text().await.unwrap_or_default();
                self.status_line = format!(
                    "Dispatch rejected ({status}): {}",
                    crate::auth::redact_secrets(&body)
                );
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "pipeline-dispatch",
                    "Dispatch failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn resume_latest_pipeline(&mut self) {
        let paused = self
            .recent_pipelines
            .iter()
            .find(|p| p.get("status").and_then(Value::as_str) == Some("awaiting_hitl"));
        let Some(pipe) = paused else {
            self.status_line = "No HITL-paused 4-stage pipeline to resume.".to_string();
            return;
        };
        let Some(pipe_id) = pipe.get("id").and_then(Value::as_str).map(str::to_owned) else {
            return;
        };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/agent/pipelines/{pipe_id}/resume",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.send().await {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!("pipeline: resumed {pipe_id} after HITL gate"));
                self.status_line = format!("Resumed 4-stage pipeline {pipe_id}.");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                self.status_line = format!("Pipeline resume rejected (HTTP {})", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "pipeline-resume",
                    "Pipeline resume failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn run_doctor_audit(&mut self) {
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let url = format!("{}/doctor", self.edge_url.trim_end_matches('/'));
        match client.get(url).send().await {
            Ok(res) if res.status().is_success() => {
                if let Ok(body) = res.json::<Value>().await {
                    let overall = body
                        .get("overallStatus")
                        .and_then(Value::as_str)
                        .unwrap_or("unknown")
                        .to_uppercase();
                    let passed = body.get("passedCount").and_then(Value::as_u64).unwrap_or(0);
                    let warn = body.get("warnCount").and_then(Value::as_u64).unwrap_or(0);
                    let fail = body.get("failedCount").and_then(Value::as_u64).unwrap_or(0);
                    let ms = body.get("durationMs").and_then(Value::as_u64).unwrap_or(0);
                    self.doctor_summary =
                        format!("{overall} · {passed} pass / {warn} warn / {fail} fail ({ms}ms)");
                    self.push_feed(format!("doctor: {}", self.doctor_summary));
                    self.status_line = format!("Monorepo Doctor: {}", self.doctor_summary);
                }
            }
            Ok(res) => {
                self.status_line = format!("Doctor endpoint returned HTTP {}", res.status());
            }
            Err(err) => {
                self.status_line =
                    crate::auth::report_failure("doctor", "Doctor unreachable", &err.to_string());
            }
        }
    }

    pub(crate) async fn run_verifier_subagent(&mut self) {
        let started = Instant::now();
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        if let Some(ver) = self.sub_agents.iter_mut().find(|s| s.role == "verifier") {
            ver.status = "RUNNING".to_string();
        }
        let mut req = client.post(format!(
            "{}/agent/verify",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        let payload = json!({ "checks": ["boundaries", "brain_verify"] });
        match req.json(&payload).send().await {
            Ok(res) if res.status().is_success() => {
                let ms = started.elapsed().as_secs_f64() * 1000.0;
                // The span records what the verifier did and how long it
                // took, so the count of the spans is a measurement.
                self.record_span("verifier.gates", ms, "OK");
                if let Some(ver) = self.sub_agents.iter_mut().find(|s| s.role == "verifier") {
                    ver.status = format!("PASS ({ms:.0}ms)");
                }
                self.push_feed(format!(
                    "verifier: boundaries + brain_verify OK ({ms:.0}ms)"
                ));
                self.status_line = format!("Verifier Sub-Agent passed in {ms:.1}ms");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                if let Some(ver) = self.sub_agents.iter_mut().find(|s| s.role == "verifier") {
                    ver.status = format!("HTTP {}", res.status());
                }
                self.status_line = format!(
                    "Verifier rejected ({}): set CRAFT_OIDC_ACCESS_TOKEN",
                    res.status()
                );
            }
            Err(err) => {
                if let Some(ver) = self.sub_agents.iter_mut().find(|s| s.role == "verifier") {
                    ver.status = "OFFLINE".to_string();
                }
                self.status_line = crate::auth::report_failure(
                    "verifier",
                    "Verifier unreachable",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn decide_selected_patch(&mut self, approve: bool) {
        let Some(patch) = self.staged_patches.get(self.selected_patch) else {
            self.status_line = "No staged patch selected to approve/reject.".to_string();
            return;
        };
        let Some(patch_id) = patch.get("id").and_then(Value::as_str).map(str::to_owned) else {
            return;
        };
        let action = if approve { "approve" } else { "reject" };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/agent/patches/{patch_id}/{action}",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.send().await {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!("hitl: patch {patch_id} -> {action}d"));
                self.status_line =
                    format!("Patch {patch_id} {action}d and sealed in SHA-256 audit chain.");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                self.status_line = format!("Patch {action} rejected (HTTP {})", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "patch-hitl",
                    &format!("Patch {action} failed"),
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn rollback_selected_patch(&mut self) {
        let Some(patch) = self.staged_patches.get(self.selected_patch) else {
            self.status_line = "No applied patch selected to roll back.".to_string();
            return;
        };
        let Some(patch_id) = patch.get("id").and_then(Value::as_str).map(str::to_owned) else {
            return;
        };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/agent/patches/{patch_id}/rollback",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req
            .json(&json!({ "reason": "1-click rollback triggered from Rust Ratatui TUI" }))
            .send()
            .await
        {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!(
                    "rollback: restored pre-apply snapshot for {patch_id}"
                ));
                self.status_line = format!("Rolled back patch {patch_id} from SQLite snapshot.");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                self.status_line = format!("Rollback rejected (HTTP {})", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "patch-rollback",
                    "Rollback failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn decide_selected_batch(&mut self, approve: bool) {
        let Some(batch) = self.patch_batches.get(self.selected_batch) else {
            self.status_line = "No atomic patch batch selected to approve/reject.".to_string();
            return;
        };
        let Some(batch_id) = batch.get("id").and_then(Value::as_str).map(str::to_owned) else {
            return;
        };
        let action = if approve { "approve" } else { "reject" };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/agent/batches/{batch_id}/{action}",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.send().await {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!("batch: {batch_id} -> {action}d atomically"));
                self.status_line =
                    format!("Atomic batch {batch_id} {action}d (Policy Guard + Auto-Verify).");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                let status = res.status();
                let body = res.text().await.unwrap_or_default();
                self.status_line = format!(
                    "Batch {action} blocked ({status}): {}",
                    crate::auth::redact_secrets(&body)
                );
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "batch-hitl",
                    &format!("Batch {action} failed"),
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn rollback_selected_batch(&mut self) {
        let Some(batch) = self.patch_batches.get(self.selected_batch) else {
            self.status_line = "No applied atomic batch selected to roll back.".to_string();
            return;
        };
        let Some(batch_id) = batch.get("id").and_then(Value::as_str).map(str::to_owned) else {
            return;
        };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/agent/batches/{batch_id}/rollback",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req
            .json(&json!({ "reason": "1-click collective rollback from Rust Ratatui TUI" }))
            .send()
            .await
        {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!(
                    "batch: collective rollback restored all files in {batch_id}"
                ));
                self.status_line =
                    format!("Collective rollback completed for atomic batch {batch_id}.");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                self.status_line = format!("Batch rollback rejected (HTTP {})", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "batch-rollback",
                    "Batch rollback failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn install_selected_cartridge(&mut self) {
        let Some(entry) = self.cartridge_catalog.get(self.selected_cartridge) else {
            self.status_line = "No starter cartridge selected in local marketplace.".to_string();
            return;
        };
        let Some(pack_id) = entry
            .get("packId")
            .and_then(Value::as_str)
            .map(str::to_owned)
        else {
            return;
        };
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let mut req = client.post(format!(
            "{}/cartridges/install",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.json(&json!({ "packId": pack_id })).send().await {
            Ok(res) if res.status().is_success() => {
                self.push_feed(format!("cartridge: installed starter pack {pack_id}"));
                self.status_line =
                    format!("Installed offline starter cartridge '{pack_id}' into SQLite.");
                self.refresh_agent_status().await;
            }
            Ok(res) => {
                self.status_line = format!("Cartridge install rejected (HTTP {})", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "cartridge-install",
                    "Cartridge install failed",
                    &err.to_string(),
                );
            }
        }
    }

    pub(crate) async fn export_cartridge_seal(&mut self) {
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let url = format!("{}/cartridges/export", self.edge_url.trim_end_matches('/'));
        // The token of the caller goes with the request — the gateway
        // refuses the export of the cartridges of a caller it does not
        // know. So the export was refused to a person who had signed in.
        let token = self.auth.token().map(|value| value.to_string());
        match authorized(client.get(url), token.as_deref()).send().await {
            Ok(res) if res.status().is_success() => {
                if let Ok(body) = res.json::<Value>().await {
                    let pack_id = body.get("packId").and_then(Value::as_str).unwrap_or("pack");
                    let sha = body
                        .get("checksumSha256")
                        .and_then(Value::as_str)
                        .unwrap_or("unknown");
                    let prefix: String = sha.chars().take(16).collect();
                    let seal = format!("{pack_id} · SHA256:{prefix}");
                    self.last_exported_seal = Some(seal.clone());
                    self.push_feed(format!("cartridge: exported sealed bundle {seal}"));
                    self.status_line = format!("Exported SHA-256 sealed cartridge ({seal}).");
                }
            }
            Ok(res) => {
                self.status_line = format!("Cartridge export returned HTTP {}", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "cartridge-export",
                    "Cartridge export failed",
                    &err.to_string(),
                );
            }
        }
    }

    /// The tasks the interface shows.
    ///
    /// The query is read by the crate, so a query that finds a task in the
    /// TypeScript side finds it here as well.
    pub(crate) fn visible_tasks(&self) -> Vec<&craft_brain_core::BrainTaskRecord> {
        let query = BrainTaskQuery {
            text: Some(self.brain_search.text().to_string()),
            status: None,
            domain: None,
            world_slug: None,
        };
        search_brain_tasks(&self.index, &query)
    }

    /// The tasks that are ready to be worked on, in the order of the queue.
    pub(crate) fn ready_tasks(&self) -> Vec<&craft_brain_core::BrainTaskRecord> {
        ready_queue_tasks(&self.index, &self.graph)
    }

    /// The cycles of the graph of the brain.
    pub(crate) fn cycles(&self) -> &[Vec<String>] {
        graph_cycles(&self.graph)
    }

    /// Opens the search of the tasks.
    pub(crate) fn open_brain_search(&mut self) {
        self.brain_search = BrainSearch::Typing(String::new());
        self.selected_task = 0;
    }

    /// Closes the search and shows every task again.
    pub(crate) fn close_brain_search(&mut self) {
        self.brain_search = BrainSearch::Closed;
        self.selected_task = 0;
    }

    /// Takes the search as it was written.
    pub(crate) fn apply_brain_search(&mut self) {
        let text = self.brain_search.text().to_string();
        self.brain_search = BrainSearch::Applied(text);
        self.selected_task = 0;
    }

    /// Takes a key of the search.
    pub(crate) fn type_in_brain_search(&mut self, key: crossterm::event::KeyCode) {
        use crossterm::event::KeyCode;
        let mut text = self.brain_search.text().to_string();
        match key {
            KeyCode::Char(c) => text.push(c),
            KeyCode::Backspace => {
                text.pop();
            }
            _ => {}
        }
        self.brain_search = BrainSearch::Typing(text);
        self.selected_task = 0;
    }

    pub(crate) async fn sync_brain_to_edge(&mut self) {
        let started = Instant::now();
        let client = reqwest::Client::builder()
            .timeout(GATEWAY_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        let token = self.auth.token().unwrap_or_default().to_string();
        let tasks: Vec<_> = self
            .index
            .tasks
            .iter()
            .map(|t| {
                json!({
                    "taskId": t.id,
                    "title": t.title,
                    "status": t.status,
                    "priority": t.priority,
                    "domain": t.domain,
                    "worldSlug": t.world_slug,
                    "owner": t.owner,
                    "dependsOn": t.depends_on,
                    "tags": t.tags,
                    "contentHash": t.content_hash,
                    "hlc": t.hlc,
                    "deviceId": "coding-agent-rust-tui",
                    "updatedAt": t.updated_at,
                })
            })
            .collect();

        let mut req = client.post(format!(
            "{}/v1/brain/sync/push",
            self.edge_url.trim_end_matches('/')
        ));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        match req.json(&json!({ "tasks": tasks })).send().await {
            Ok(res) if res.status().is_success() => {
                let ms = started.elapsed().as_secs_f64() * 1000.0;
                self.push_feed(format!("brain: synced {} tasks ({ms:.1}ms)", tasks.len()));
                self.status_line = format!(
                    "Synced {} Brain tasks to Control Plane in {ms:.1}ms",
                    tasks.len()
                );
            }
            Ok(res) => {
                self.status_line = format!("Brain sync returned HTTP {}", res.status());
            }
            Err(err) => {
                self.status_line = crate::auth::report_failure(
                    "brain-sync",
                    "Brain sync offline",
                    &err.to_string(),
                );
            }
        }
    }
}
