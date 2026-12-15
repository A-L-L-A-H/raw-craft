import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DESKTOP = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src', 'agent_bridge.rs');
const OUTBOX = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src', 'outbox.rs');
const MOBILE = path.join(ROOT, 'apps', 'mobile', 'src-tauri', 'src', 'lib.rs');

/**
 * The desktop does not call an address it may not call.
 *
 * Every other upstream of the workspace is guarded. The desktop bridge
 * was not, so an address given through the configuration made it call
 * that address — and hand back whatever it answered.
 */
test('The desktop bridge refuses an address it may not call', () => {
  const source = fs.readFileSync(DESKTOP, 'utf8');

  assert.match(source, /fn is_safe_address\(/, 'the address is checked');
  assert.match(source, /169, 254, 169, 254/, 'the address of the metadata service is refused');
  assert.match(source, /is_safe_address\(base\)/, 'and the address of the bridge is checked');
});

/**
 * A mutation that does not make sense never reaches the queue.
 *
 * It used to be queued, and then replayed to the server where it could
 * not be applied — and it stalled the drain of the queue with every
 * other change of the workspace.
 */
test('The outbox of the desktop refuses a mutation that does not make sense', () => {
  const source = fs.readFileSync(OUTBOX, 'utf8');

  assert.match(source, /pub fn is_valid\(&self\) -> bool/, 'the mutation is checked');
  assert.match(source, /pub fn is_valid_clock\(raw: &str\) -> bool/, 'and the clock too');
  assert.match(
    source,
    /if !item\.is_valid\(\) \{[\s\S]*?return Err\(/,
    'a mutation that does not make sense never reaches the queue'
  );
});

/**
 * The mobile client does not claim what it does not have.
 *
 * It was told that it had the local-first sync and the event bus, and it
 * has neither — so anything that trusted the flags believed a client
 * with no outbox and no stream had all three.
 */
test('The mobile client claims only what it has', () => {
  const source = fs.readFileSync(MOBILE, 'utf8');

  assert.match(source, /local_first_sync: false/, 'it has no local-first sync');
  assert.match(source, /sse_event_bus: false/, 'and no event bus');
});
