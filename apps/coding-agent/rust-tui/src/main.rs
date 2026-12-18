mod app;
mod auth;
mod sse;
mod ui;

// The proof that the token of the caller never reaches the screen.
//
// It runs the real listener against a real address that nothing answers
// on — so the error of the client holds the address of the stream, and
// the address holds the token — and it reads the feed of the interface
// that comes out of it.
#[cfg(test)]
mod proof_test;

use crate::app::{AgentTuiState, BrainSearch, TuiTab};
use crossterm::{
    event::{self, Event, KeyCode, KeyModifiers},
    execute,
    terminal::{disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen},
};
use ratatui::{backend::CrosstermBackend, widgets::ListState, Terminal};
use std::io;
use std::path::PathBuf;
use std::time::Duration;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let brain_dir =
        std::env::var("CRAFT_BRAIN_DIR").map_or_else(|_| PathBuf::from("brain"), PathBuf::from);

    let mut state = AgentTuiState::new(&brain_dir)?;

    // The state of the agent is asked for in a task of its own, and the
    // answer is taken out of the channel when it is there.
    //
    // It used to be asked for in the loop of the drawing — so a gateway
    // that was slow or down left the interface frozen for as long as the
    // request waited, with no key to press and nothing to draw.
    let (status_tx, mut status_rx) = tokio::sync::mpsc::channel(8);
    state.request_agent_status(&status_tx);

    let mut sse_rx = sse::spawn_sse_listener(&state.edge_url, state.stream_token.clone());

    enable_raw_mode()?;
    let mut stdout = io::stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;

    let mut list_state = ListState::default();
    list_state.select(Some(0));

    loop {
        // Non-blocking drain of live SSE messages from background Tokio task
        while let Ok(msg) = sse_rx.try_recv() {
            state.ingest_sse_message(msg, &status_tx);
        }

        // The answer of the gateway, when it has arrived.
        while let Ok(update) = status_rx.try_recv() {
            state.apply_agent_status(update);
        }

        terminal.draw(|frame| ui::render_tui(frame, &state, &mut list_state))?;

        if event::poll(Duration::from_millis(80))? {
            if let Event::Key(key) = event::read()? {
                if state.prompt_modal_open {
                    match key.code {
                        KeyCode::Esc => {
                            state.prompt_modal_open = false;
                        }
                        KeyCode::Enter => {
                            state.dispatch_prompt().await;
                        }
                        KeyCode::Tab => {
                            state.prompt_is_pipeline = !state.prompt_is_pipeline;
                        }
                        KeyCode::Char('p') if key.modifiers.contains(KeyModifiers::CONTROL) => {
                            state.prompt_provider = if state.prompt_provider == "gemini" {
                                "openai-compatible"
                            } else {
                                "gemini"
                            };
                        }
                        KeyCode::Backspace => {
                            state.prompt_input.pop();
                        }
                        KeyCode::Char(c) => {
                            state.prompt_input.push(c);
                        }
                        _ => {}
                    }
                    continue;
                }

                match key.code {
                    KeyCode::Char('q')
                        if !state.prompt_modal_open
                            && state.brain_search == BrainSearch::Closed =>
                    {
                        break
                    }
                    KeyCode::Char('1') => state.active_tab = TuiTab::BrainAndPipeline,
                    KeyCode::Char('2') => state.active_tab = TuiTab::StagedDiff,
                    KeyCode::Char('3') => state.active_tab = TuiTab::McpAndSkills,
                    KeyCode::Char('4') => state.active_tab = TuiTab::PolicyAndLiveSse,
                    KeyCode::Tab => state.active_tab = state.active_tab.next(),
                    KeyCode::Char('n') => {
                        state.prompt_modal_open = true;
                    }
                    // The search of the tasks. It is written by the crate
                    // that reads the brain, so it finds the same tasks the
                    // TypeScript side finds.
                    KeyCode::Char('/') if !state.prompt_modal_open => {
                        state.open_brain_search();
                    }
                    KeyCode::Enter if state.brain_search != BrainSearch::Closed => {
                        state.apply_brain_search();
                    }
                    KeyCode::Esc if state.brain_search != BrainSearch::Closed => {
                        state.close_brain_search();
                    }
                    _ if state.brain_search != BrainSearch::Closed => {
                        state.type_in_brain_search(key.code);
                    }
                    KeyCode::Down | KeyCode::Char('j') => {
                        move_selection(&mut state, &mut list_state, true);
                    }
                    KeyCode::Up | KeyCode::Char('k') => {
                        move_selection(&mut state, &mut list_state, false);
                    }
                    KeyCode::Char('p') => {
                        if !state.staged_patches.is_empty() {
                            state.selected_patch =
                                (state.selected_patch + 1) % state.staged_patches.len();
                        }
                    }
                    KeyCode::Char('b') => {
                        if !state.patch_batches.is_empty() {
                            state.selected_batch =
                                (state.selected_batch + 1) % state.patch_batches.len();
                        }
                    }
                    KeyCode::Char('c') => {
                        if !state.cartridge_catalog.is_empty() {
                            state.selected_cartridge =
                                (state.selected_cartridge + 1) % state.cartridge_catalog.len();
                        }
                    }
                    _ => {
                        run_the_command(&mut state, key.code).await;
                    }
                }
            }
        }
    }

    disable_raw_mode()?;
    execute!(terminal.backend_mut(), LeaveAlternateScreen)?;
    terminal.show_cursor()?;
    Ok(())
}

/// Moves the selection among the tasks that are shown.
///
/// The tasks are the ones the query of the search allows, so the selection
/// moves among those and not among all of them.
fn move_selection(state: &mut AgentTuiState, list_state: &mut ListState, forward: bool) {
    let count = state.visible_tasks().len();
    if count == 0 {
        return;
    }
    state.selected_task = if forward {
        (state.selected_task + 1) % count
    } else if state.selected_task == 0 {
        count - 1
    } else {
        state.selected_task - 1
    };
    list_state.select(Some(state.selected_task));
}

/// The commands of the interface that do their work.
async fn run_the_command(state: &mut AgentTuiState, code: KeyCode) {
    match code {
        KeyCode::Char('v') => state.run_verifier_subagent().await,
        KeyCode::Char('d') => state.run_doctor_audit().await,
        KeyCode::Char('a') => state.decide_selected_patch(true).await,
        KeyCode::Char('x') => state.decide_selected_patch(false).await,
        KeyCode::Char('r') => state.rollback_selected_patch().await,
        KeyCode::Char('A') => state.decide_selected_batch(true).await,
        KeyCode::Char('X') => state.decide_selected_batch(false).await,
        KeyCode::Char('R') => state.rollback_selected_batch().await,
        KeyCode::Char('i') => state.install_selected_cartridge().await,
        KeyCode::Char('e') => state.export_cartridge_seal().await,
        KeyCode::Char('u') => state.resume_latest_pipeline().await,
        KeyCode::Char('s') => state.sync_brain_to_edge().await,
        // The interface signs in for itself with the
        // authorization code flow and PKCE, and sends the spans
        // it recorded to the collector.
        KeyCode::Char('S') => state.sign_in_with_pkce("usr-mina").await,
        KeyCode::Char('E') => state.export_spans().await,
        _ => {}
    }
}
