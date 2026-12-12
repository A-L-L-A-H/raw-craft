## Summary
- Related Brain Task ID (`TASK-XXX`):
- Target Branch (`dev` for features/fixes, `main` ONLY when promoting from `dev`):

## Enterprise Quality Checklist
- [ ] `npm run boundaries:check` passes (0 layer violations, 0 contract checksum drift)
- [ ] `npm run brain:verify` passes (`brain/index.json` & `brain/graph.json` up to date, 0 cycles)
- [ ] `npm run verify` passes (`tsc --noEmit`, all tests, production build)
- [ ] Rust changes pass `cargo fmt --check` & `cargo clippy --workspace --all-targets -- -D warnings`
- [ ] Cloudflare Edge OIDC / Webhook / OTel changes preserve SSRF & HMAC-SHA256 invariants
