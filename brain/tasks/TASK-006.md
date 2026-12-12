---
id: TASK-006
title: Mature Coding Agent Sub-Agents & Live Control Plane UI in CRAFT Web OS
status: done
priority: P0
domain: control-plane
worldSlug: crew-district
owner: mina@craft.studio
dependsOn:
  - TASK-004
  - TASK-005
tags:
  - coding-agent
  - sub-agents
  - oidc
  - webhooks
  - otel-dx
updatedAt: 2026-12-12T07:00:00.000Z
---

# Objective
Deliver a real workspace-confined Coding Agent tool sandbox (`list_files`, `read_file`, `grep_search`, `propose_edit`, `apply_edit`, allowlisted `run_check`), 4 specialized Sub-Agents (`architect`, `coder`, `reviewer`, `verifier`) emitting OpenTelemetry spans, upgraded 4-pane Rust Ratatui TUI, and live Control Plane UI panels mounted inside `85 Identity Keep`, `09 Portal Gate`, `04 Crew District`, `19 Observatory`, and `02 Mission Yard`.
