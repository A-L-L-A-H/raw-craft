import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftComputeBridge, validateSafeRustEngineUrl } from '../../packages/compute-bridge/src/index.ts';
import { validateSafeEdgeUpstreamUrl } from '../../apps/api/src/bridge/edgeSyncBridge.ts';
import { validateSafeControlPlaneUrl } from '../../apps/api/src/routes/controlPlaneProxy.ts';
import { validateSafeCoreServerUrl } from '../../apps/api/src/routes/coreServerProxy.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * Every upstream the workspace calls over the network is guarded.
 *
 * The data plane hands the work to four upstreams: the Go control plane,
 * the Rust core server, the Cloudflare edge, and the Rust compute sidecar.
 * Three of them were checked before they were called. The fourth was not,
 * so an address that pointed at a private network or at a metadata
 * address was called, and whatever it answered was handed back.
 */
test('The address of the compute sidecar is guarded', () => {
  // A private address is refused.
  for (const host of [
    'http://10.0.0.5:4000',
    'http://192.168.1.5:4000',
    'http://172.16.0.5:4000',
    'http://169.254.169.254/latest/meta-data',
    'http://0.0.0.0:4000',
    'http://[::1]:4000',
    'http://sidecar.internal:4000',
    'http://sidecar.local:4000',
  ]) {
    const check = validateSafeRustEngineUrl(host);
    assert.equal(check.ok, false, `${host} must be refused`);
  }

  // A public address over https is allowed.
  const publicCheck = validateSafeRustEngineUrl('https://compute.craft-ops.example');
  assert.equal(publicCheck.ok, true, 'a public address over https is allowed');

  // A local address over http is allowed, for development.
  for (const local of [
    'http://localhost:4000',
    'http://127.0.0.1:4000',
    'http://server-rust:4000',
  ]) {
    const check = validateSafeRustEngineUrl(local);
    assert.equal(check.ok, true, `${local} must be allowed for development`);
  }

  // A public address over http is refused.
  const plain = validateSafeRustEngineUrl('http://compute.craft-ops.example');
  assert.equal(plain.ok, false, 'a public address over http must be refused');
});

test('A refused address is not called at all', () => {
  const bridge = new CraftComputeBridge({
    rustEngineUrl: 'http://169.254.169.254/latest/meta-data',
  });

  // The bridge falls back to the TypeScript kernels rather than calling it.
  assert.equal(bridge.getMode(), 'ts-parity-fallback');
  assert.equal(bridge.getRustUrl(), null, 'the refused address is not kept');
  assert.ok(
    bridge.getRustUrlError(),
    'the reason the address was refused is reported'
  );
});

test('An allowed address is kept', () => {
  const bridge = new CraftComputeBridge({
    rustEngineUrl: 'http://localhost:4000/',
  });

  assert.equal(bridge.getMode(), 'rust-remote');
  assert.equal(bridge.getRustUrl(), 'http://localhost:4000', 'the address is kept');
  assert.equal(bridge.getRustUrlError(), null, 'there is nothing to report');
});

test('The health report says why the sidecar was refused', async () => {
  const bridge = new CraftComputeBridge({
    rustEngineUrl: 'http://10.1.2.3:4000',
  });

  const health = await bridge.checkHealth();
  assert.equal(health.rustReachable, false);
  assert.equal(health.activeEngine, 'ts-parity-fallback');
  assert.ok(health.rustUrlError, 'the report says why the address was refused');
});

test('Every upstream the workspace calls over the network is guarded', () => {
  const guards: Array<[string, string]> = [
    ['CRAFT_CONTROL_PLANE_GO_URL', 'apps/api/src/routes/controlPlaneProxy.ts'],
    ['CRAFT_CORE_SERVER_URL', 'apps/api/src/routes/coreServerProxy.ts'],
    ['CRAFT_EDGE_URL', 'apps/api/src/bridge/edgeSyncBridge.ts'],
    ['CRAFT_RUST_ENGINE_URL', 'packages/compute-bridge/src/index.ts'],
  ];

  for (const [variable, file] of guards) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(
      /validateSafe|isSafe|assertSafe/.test(source),
      `${file} checks the address of ${variable} before it calls it`
    );
    // The rules of the address are in one place.
    //
    // They were written out again in every one of those places, and the
    // copies did not agree: some of them refused an address that an IPv6
    // address maps, and some of them did not; some of them refused an
    // address that is written as a number, and some of them did not. So
    // the guard refused the thing it promised to refuse — in the shapes
    // that were written in another shape.
    assert.match(
      source,
      /isPrivateOrMetadataHost\(/,
      `${file} holds to the rules of the address that are in one place`
    );
  }
});

/**
 * Every upstream refuses the address of the machine, in every shape it
 * is written in.
 */
test('Every upstream refuses the address of the machine in every shape', () => {
  const guards: Array<[string, (url: string) => { ok: boolean }]> = [
    ['the compute sidecar', validateSafeRustEngineUrl],
    ['the Go control plane', validateSafeControlPlaneUrl],
    ['the Rust core server', validateSafeCoreServerUrl],
    ['the edge', validateSafeEdgeUpstreamUrl],
  ];

  for (const [name, guard] of guards) {
    for (const url of [
      'https://[::ffff:127.0.0.1]/',
      'https://[fd00::1]/',
      'https://[fe80::1]/',
      'https://2130706433/',
      'https://017700000001/',
      'https://0x7f000001/',
      'https://169.254.169.254/',
      'https://10.0.0.1/',
      'https://127.0.0.1/',
    ]) {
      assert.equal(
        guard(url).ok,
        false,
        `${name} refuses ${url} — it is the address of the machine`
      );
    }
  }
});
