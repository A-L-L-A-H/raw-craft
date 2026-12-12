# `@craft/mobile` — CRAFT Tauri v2 Mobile Shell (Android & iOS)

Native mobile surface registered in `contracts/workspace-registry.json` (`category: surface-native`, `runtime: tauri-rust`).

## Capabilities
- Shares the compiled CRAFT Web OS frontend (`dist/`) and communicates exclusively via `@craft/sdk`.
- Connects to `/api/bootstrap` for single-roundtrip initial state hydration and `/api/events/stream` for real-time SSE deltas.
- Uses IndexedDB + Hybrid Logical Clock (HLC) local-first offline outbox syncing with `/api/sync/push` and `/api/sync/pull`.
- Configured for Android (`minSdkVersion: 26`) and iOS (`minimumSystemVersion: 15.0`) in `src-tauri/tauri.conf.json`.
