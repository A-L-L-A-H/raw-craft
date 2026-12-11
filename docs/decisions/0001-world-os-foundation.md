# ADR 0001: World-First Navigation & Modular Monolith

- **Status**: Accepted
- **Date**: 2026-12-11

## Context
CRAFT unites 9 operating environments for humans and AI agents. Traditional SaaS sidebars flatten product identity into generic admin chrome, while pure game HUDs sacrifice speed for daily engineering work.

## Decision
1. Render the full-viewport illustrated **CRAFT World** as the primary entry screen (`/`).
2. Pair spatial building selection with instant power-user escape hatches: Command Palette (`Cmd/Ctrl+K`), World Atlas (`M`), direct numeric shortcuts (`1`–`9`), and browser history routes (`/world/:slug`).
3. Maintain a single modular monolith with SQLite migrations and zero external infrastructure dependencies in Phase 01.
