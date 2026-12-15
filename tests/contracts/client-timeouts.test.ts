import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TUI_APP = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'app.rs');
const TUI_SSE = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'sse.rs');
const DESKTOP_BRIDGE = path.join(
  ROOT,
  'apps',
  'desktop',
  'src-tauri',
  'src',
  'agent_bridge.rs'
);

/**
 * A client that waits for ever leaves the window hanging.
 *
 * The client used to wait for ever, so a gateway that was down left the
 * interface hanging with no answer and no way of knowing that it was
 * waiting.
 */
test('The client of the coding agent waits for the gateway', () => {
  const app = fs.readFileSync(TUI_APP, 'utf8');

  assert.match(
    app,
    /const GATEWAY_TIMEOUT: Duration = Duration::from_secs\(\d+\)/,
    'the wait of the gateway is named'
  );

  // Every client waits for the gateway.
  //
  // The plain client is only the last resort, for the case where the
  // client cannot be built — it is the one that waits for ever.
  const plain = app.match(/reqwest::Client::new\(\)/g) ?? [];
  const waiting = app.match(/\.timeout\(GATEWAY_TIMEOUT\)/g) ?? [];
  assert.ok(
    waiting.length >= 10,
    `every client waits for the gateway: ${waiting.length} of them`
  );
  assert.equal(
    plain.length,
    waiting.length,
    'the plain client is only the last resort, for every client that waits'
  );
});

test('The client of the desktop waits for the gateway', () => {
  const source = fs.readFileSync(DESKTOP_BRIDGE, 'utf8');

  assert.match(
    source,
    /const GATEWAY_TIMEOUT: std::time::Duration/,
    'the wait of the gateway is named'
  );
  assert.match(
    source,
    /\.timeout\(GATEWAY_TIMEOUT\)/,
    'the client waits for the gateway'
  );
  assert.match(
    source,
    /\.connect_timeout\(CONNECT_TIMEOUT\)/,
    'and for the gateway to be reached'
  );
});

/**
 * A stream stays open — that is the point of it.
 *
 * A timeout on the whole request would cut the stream, so only the
 * wait for the gateway to be reached is bounded.
 */
test('The stream of the events is not cut by a timeout', () => {
  const source = fs.readFileSync(TUI_SSE, 'utf8');

  assert.match(
    source,
    /\.connect_timeout\(/,
    'the wait for the gateway to be reached is bounded'
  );
  assert.equal(
    /\.timeout\(/.test(source),
    false,
    'the stream itself is not cut by a timeout'
  );
});
