use crate::app::{AgentTuiState, BrainSearch, TuiTab};
use ratatui::{
    layout::{Constraint, Direction, Layout, Rect},
    style::{Color, Modifier, Style},
    text::{Line, Span},
    widgets::{Block, Borders, Clear, List, ListItem, ListState, Paragraph, Tabs, Wrap},
    Frame,
};
use serde_json::Value;

pub(crate) fn render_tui(frame: &mut Frame<'_>, state: &AgentTuiState, list_state: &mut ListState) {
    let root = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(3),
            Constraint::Length(3),
            Constraint::Min(12),
            Constraint::Length(3),
        ])
        .split(frame.area());

    let sse_label = if state.sse_connected {
        "SSE:LIVE"
    } else {
        "SSE:POLL"
    };
    // The header says where the token came from and how many spans are
    // waiting to be sent, so both are a measurement rather than a claim.
    let auth_label = match state.auth.token() {
        Some(_) => format!("Auth:{}", state.auth.source),
        None => "Auth:none".to_string(),
    };
    let header = Paragraph::new(Line::from(vec![
        Span::styled(
            " CRAFT FORGE LOOM TUI v2 ",
            Style::default()
                .fg(Color::Black)
                .bg(Color::Rgb(255, 106, 34))
                .add_modifier(Modifier::BOLD),
        ),
        Span::raw(format!(
            "  {} · {} · Contract v{} ({}) · Batches:{} · Patches:{} · Packs:{} · Skills:{} · Spans:{} ",
            sse_label,
            auth_label,
            state.contract_version,
            &state.contract_checksum[..10.min(state.contract_checksum.len())],
            state.patch_batches.len(),
            state.staged_patches.len(),
            state.cartridge_catalog.len(),
            state.skills.len(),
            state.spans.len()
        )),
    ]))

    .block(
        Block::default()
            .borders(Borders::ALL)
            .title(" Local-First Polyglot Coding Agent & Live Control Plane "),
    );
    frame.render_widget(header, root[0]);

    let tab_titles: Vec<Line> = TuiTab::ALL.iter().map(|t| Line::from(t.title())).collect();
    let selected_tab_idx = TuiTab::ALL
        .iter()
        .position(|t| *t == state.active_tab)
        .unwrap_or(0);
    let tabs = Tabs::new(tab_titles)
        .select(selected_tab_idx)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Workspace Tabs ([1-4] or [Tab]) "),
        )
        .highlight_style(
            Style::default()
                .fg(Color::Black)
                .bg(Color::Rgb(217, 240, 74))
                .add_modifier(Modifier::BOLD),
        );
    frame.render_widget(tabs, root[1]);

    match state.active_tab {
        TuiTab::BrainAndPipeline => render_brain_and_pipeline(frame, root[2], state, list_state),
        TuiTab::StagedDiff => render_staged_diff(frame, root[2], state),
        TuiTab::McpAndSkills => render_mcp_and_skills(frame, root[2], state),
        TuiTab::PolicyAndLiveSse => render_policy_and_sse(frame, root[2], state),
    }

    let footer = Paragraph::new(state.status_line.as_str()).block(
        Block::default()
            .borders(Borders::ALL)
            .title(" Command Status "),
    );
    frame.render_widget(footer, root[3]);

    if state.prompt_modal_open {
        render_prompt_modal(frame, state);
    }

    if state.brain_search != BrainSearch::Closed {
        render_brain_search(frame, state);
    }
}

/// The search of the tasks.
///
/// The search is written by the crate that reads the brain, so a query that
/// finds a task on the TypeScript side finds it here as well.
fn render_brain_search(frame: &mut Frame<'_>, state: &AgentTuiState) {
    let area = centered_rect(72, 20, frame.area());
    frame.render_widget(Clear, area);

    let line = Line::from(vec![
        Span::styled("Search: ", Style::default().fg(Color::Rgb(255, 106, 36))),
        Span::raw(state.brain_search.text().to_string()),
        Span::styled("▏", Style::default().fg(Color::Rgb(217, 240, 74))),
    ]);

    frame.render_widget(
        Paragraph::new(line).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Search Brain Tasks (Enter to apply · Esc to clear) "),
        ),
        area,
    );
}

fn render_brain_and_pipeline(
    frame: &mut Frame<'_>,
    area: Rect,
    state: &AgentTuiState,
    list_state: &mut ListState,
) {
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(48), Constraint::Percentage(52)])
        .split(area);

    // The left column carries the tasks and what the graph of the brain
    // says about them.
    let left_rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Percentage(60), Constraint::Percentage(40)])
        .split(cols[0]);

    // The tasks are read by the query, so a search finds the same tasks
    // the TypeScript side finds.
    let visible = state.visible_tasks();
    let task_items: Vec<ListItem> = visible
        .iter()
        .map(|t| {
            ListItem::new(format!(
                "[{}] {} ({}) · {}",
                t.priority, t.id, t.status, t.title
            ))
        })
        .collect();

    // The title says what is shown, so a search that found nothing is
    // visible as such.
    let title = if state.brain_search.text().trim().is_empty() {
        format!(" Indexed Brain Tasks ({}) ([j/k]) ", visible.len())
    } else {
        format!(
            " Indexed Brain Tasks matching \"{}\" ({}) ([j/k]) ",
            state.brain_search.text(),
            visible.len()
        )
    };

    let task_list = List::new(task_items)
        .block(Block::default().borders(Borders::ALL).title(title))
        .highlight_style(
            Style::default()
                .fg(Color::Black)
                .bg(Color::Rgb(217, 240, 74))
                .add_modifier(Modifier::BOLD),
        );
    frame.render_stateful_widget(task_list, left_rows[0], list_state);

    render_brain_graph(frame, left_rows[1], state);

    let right_rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Percentage(48), Constraint::Percentage(52)])
        .split(cols[1]);

    let subagent_lines: Vec<Line> = state
        .sub_agents
        .iter()
        .map(|sa| {
            Line::from(vec![
                Span::styled(
                    format!("{:<10}", sa.role),
                    Style::default()
                        .fg(Color::Rgb(255, 106, 36))
                        .add_modifier(Modifier::BOLD),
                ),
                Span::raw(format!(
                    " [{:<11}] {:<12} · {}",
                    sa.mode, sa.status, sa.tools
                )),
            ])
        })
        .collect();
    frame.render_widget(
        Paragraph::new(subagent_lines)
            .wrap(Wrap { trim: true })
            .block(
                Block::default()
                    .borders(Borders::ALL)
                    .title(" 4 Scoped Sub-Agents "),
            ),
        right_rows[0],
    );

    let pipeline_lines: Vec<Line> = if state.recent_pipelines.is_empty() {
        vec![Line::from(
            "No 4-stage pipelines recorded yet. Press [n] to dispatch or [u] to resume HITL checkpoint.",
        )]
    } else {
        state
            .recent_pipelines
            .iter()
            .take(6)
            .map(|p| {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("pipe");
                let status = p.get("status").and_then(Value::as_str).unwrap_or("unknown");
                let goal = p.get("goal").and_then(Value::as_str).unwrap_or("");
                Line::from(format!("{id} [{status}] · {goal}"))
            })
            .collect()
    };
    frame.render_widget(
        Paragraph::new(pipeline_lines)
            .wrap(Wrap { trim: true })
            .block(
                Block::default()
                    .borders(Borders::ALL)
                    .title(" Recent 4-Stage Pipelines ([u] Resume HITL) "),
            ),
        right_rows[1],
    );
}

/// What the graph of the brain says: the queue of what is ready to be
/// worked on, and the cycles it holds.
fn render_brain_graph(frame: &mut Frame<'_>, area: Rect, state: &AgentTuiState) {
    let ready = state.ready_tasks();
    let cycles = state.cycles();

    let mut graph_lines: Vec<Line> = Vec::new();
    if ready.is_empty() {
        graph_lines.push(Line::from("Ready queue is empty."));
    } else {
        for t in ready.iter().take(5) {
            graph_lines.push(Line::from(format!(
                "→ {} ({}) · {}",
                t.id, t.status, t.title
            )));
        }
    }
    if cycles.is_empty() {
        graph_lines.push(Line::from("No cycles in the task graph."));
    } else {
        for cycle in cycles.iter().take(3) {
            graph_lines.push(Line::from(format!("⟳ {}", cycle.join(" → "))));
        }
    }

    frame.render_widget(
        Paragraph::new(graph_lines).wrap(Wrap { trim: true }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Brain Graph (Ready Queue · Cycles) "),
        ),
        area,
    );
}

fn render_staged_diff(frame: &mut Frame<'_>, area: Rect, state: &AgentTuiState) {
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(8), Constraint::Min(10)])
        .split(area);

    // Top strip: Atomic Multi-File Patch Batches
    let batch_items: Vec<ListItem> = if state.patch_batches.is_empty() {
        vec![ListItem::new(
            "No atomic multi-file patch batches staged. [b] Cycle · [A] Approve Batch · [X] Reject · [R] Collective Rollback",
        )]
    } else {
        state
            .patch_batches
            .iter()
            .enumerate()
            .map(|(i, b)| {
                let id = b.get("id").and_then(Value::as_str).unwrap_or("batch");
                let title = b.get("title").and_then(Value::as_str).unwrap_or("untitled");
                let st = b.get("status").and_then(Value::as_str).unwrap_or("");
                let files = b
                    .get("filePaths")
                    .and_then(Value::as_array)
                    .map_or(0, Vec::len);
                let marker = if i == state.selected_batch { ">" } else { " " };
                ListItem::new(format!("{marker} {id} [{st}] ({files} files) · {title}"))
            })
            .collect()
    };
    frame.render_widget(
        List::new(batch_items).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Atomic Multi-File Patch Batches ([b] Next · [A] Approve · [X] Reject · [R] Rollback All) "),
        ),
        rows[0],
    );

    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(34), Constraint::Percentage(66)])
        .split(rows[1]);

    let patch_items: Vec<ListItem> = if state.staged_patches.is_empty() {
        vec![ListItem::new("No staged or applied patches in SQLite.")]
    } else {
        state
            .staged_patches
            .iter()
            .enumerate()
            .map(|(i, p)| {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("patch");
                let st = p.get("status").and_then(Value::as_str).unwrap_or("");
                let fp = p.get("filePath").and_then(Value::as_str).unwrap_or("");
                let marker = if i == state.selected_patch { ">" } else { " " };
                ListItem::new(format!("{marker} {id} [{st}] · {fp}"))
            })
            .collect()
    };
    frame.render_widget(
        List::new(patch_items).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Patch Ledger ([p] Next) "),
        ),
        cols[0],
    );

    let diff_text = state
        .staged_patches
        .get(state.selected_patch)
        .map_or_else(
            || {
                "Select a staged patch to review unified diff.\nShortcuts: [a] Approve + Auto-Verify · [x] Reject · [r] 1-Click Rollback".to_string()
            },
            |p| {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("patch");
                let fp = p.get("filePath").and_then(Value::as_str).unwrap_or("");
                let st = p.get("status").and_then(Value::as_str).unwrap_or("");
                let diff = p.get("unifiedDiff").and_then(Value::as_str).unwrap_or("");
                format!("PATCH {id} [{st}] · {fp}\n\n{diff}")
            },
        );
    frame.render_widget(
        Paragraph::new(diff_text).wrap(Wrap { trim: false }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Unified Diff & HITL Gate ([a]/[x]/[r]) "),
        ),
        cols[1],
    );
}

fn render_mcp_and_skills(frame: &mut Frame<'_>, area: Rect, state: &AgentTuiState) {
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(9), Constraint::Min(8)])
        .split(area);

    // Top strip: Offline Starter Cartridge Marketplace
    let pack_items: Vec<ListItem> = if state.cartridge_catalog.is_empty() {
        vec![ListItem::new(
            "Connect to local Control Plane to browse 4 curated offline Starter Cartridge Packs.",
        )]
    } else {
        state
            .cartridge_catalog
            .iter()
            .enumerate()
            .map(|(i, pack)| {
                let pack_id = pack.get("packId").and_then(Value::as_str).unwrap_or("pack");
                let name = pack
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or("Cartridge");
                let installed = pack
                    .get("installed")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let flag = if installed { "INSTALLED" } else { "AVAILABLE" };
                let marker = if i == state.selected_cartridge {
                    ">"
                } else {
                    " "
                };
                ListItem::new(format!("{marker} [{flag}] {name} ({pack_id})"))
            })
            .collect()
    };
    let seal_hint = state
        .last_exported_seal
        .as_deref()
        .unwrap_or("Press [e] to export SHA-256 bundle");
    frame.render_widget(
        List::new(pack_items).block(Block::default().borders(Borders::ALL).title(format!(
            " Offline Cartridge Marketplace ([c] Next · [i] Install · [e] Export) · {seal_hint} "
        ))),
        rows[0],
    );

    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(50), Constraint::Percentage(50)])
        .split(rows[1]);

    let mcp_lines: Vec<Line> = if state.mcp_servers.is_empty() {
        vec![Line::from(
            "Connect to local Control Plane to inspect 5 Starter MCP servers.",
        )]
    } else {
        state
            .mcp_servers
            .iter()
            .map(|m| {
                let name = m.get("name").and_then(Value::as_str).unwrap_or("mcp");
                let uri = m.get("uri").and_then(Value::as_str).unwrap_or("");
                let enabled = m.get("enabled").and_then(Value::as_bool).unwrap_or(false);
                let flag = if enabled { "ON " } else { "OFF" };
                Line::from(format!("[{flag}] {name} · {uri}"))
            })
            .collect()
    };
    frame.render_widget(
        Paragraph::new(mcp_lines).wrap(Wrap { trim: true }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Starter Local MCP Servers (JSON-RPC 2.0) "),
        ),
        cols[0],
    );

    let skill_lines: Vec<Line> = if state.skills.is_empty() {
        vec![Line::from(
            "Connect to local Control Plane to inspect Local Skill Cartridges.",
        )]
    } else {
        state
            .skills
            .iter()
            .map(|s| {
                let name = s.get("name").and_then(Value::as_str).unwrap_or("skill");
                let cat = s.get("category").and_then(Value::as_str).unwrap_or("");
                let enabled = s.get("enabled").and_then(Value::as_bool).unwrap_or(false);
                let flag = if enabled { "MOUNTED" } else { "MUTED  " };
                Line::from(format!("[{flag}] {name} ({cat})"))
            })
            .collect()
    };
    frame.render_widget(
        Paragraph::new(skill_lines).wrap(Wrap { trim: true }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Mounted Skill Cartridges "),
        ),
        cols[1],
    );
}

fn render_policy_and_sse(frame: &mut Frame<'_>, area: Rect, state: &AgentTuiState) {
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(6), Constraint::Min(6)])
        .split(area);

    let gov_text = format!(
        "Policy Guard: {}\nMonorepo Doctor ([d]): {}\nControl Plane: {}",
        state.policy_summary, state.doctor_summary, state.edge_url
    );
    frame.render_widget(
        Paragraph::new(gov_text).wrap(Wrap { trim: true }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Policy Guard & Polyglot Monorepo Doctor "),
        ),
        rows[0],
    );

    let feed_text = state.tool_feed.join("\n");
    frame.render_widget(
        Paragraph::new(feed_text).wrap(Wrap { trim: true }).block(
            Block::default()
                .borders(Borders::ALL)
                .title(" Live SSE Stream & Tool Execution Feed "),
        ),
        rows[1],
    );
}

fn render_prompt_modal(frame: &mut Frame<'_>, state: &AgentTuiState) {
    let area = centered_rect(72, 42, frame.area());
    frame.render_widget(Clear, area);

    let mode_label = if state.prompt_is_pipeline {
        "4-Stage Pipeline (Architect->Coder->Reviewer->Verifier)"
    } else {
        "Single Orchestrator Session"
    };
    let text = format!(
        "Mode ([Tab] toggle): {mode_label}\nProvider ([Ctrl+P] toggle): {}\n\nObjective:\n> {}_\n\n[Enter] Dispatch · [Esc] Cancel",
        state.prompt_provider, state.prompt_input
    );
    let modal = Paragraph::new(text).wrap(Wrap { trim: false }).block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(Style::default().fg(Color::Rgb(255, 106, 36)))
            .title(" Dispatch Coding Agent / 4-Stage Pipeline "),
    );
    frame.render_widget(modal, area);
}

fn centered_rect(percent_x: u16, percent_y: u16, r: Rect) -> Rect {
    let popup_v = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Percentage((100 - percent_y) / 2),
            Constraint::Percentage(percent_y),
            Constraint::Percentage((100 - percent_y) / 2),
        ])
        .split(r);
    Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Percentage((100 - percent_x) / 2),
            Constraint::Percentage(percent_x),
            Constraint::Percentage((100 - percent_x) / 2),
        ])
        .split(popup_v[1])[1]
}
