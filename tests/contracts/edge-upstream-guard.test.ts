import assert from 'node:assert/strict';
import test from 'node:test';
import { validateSafeEdgeUpstreamUrl } from '../../apps/api/src/bridge/edgeSyncBridge.ts';
import { validateSafeRustEngineUrl } from '../../packages/compute-bridge/src/index.ts';

/**
 * The address of the edge may not be the address of the machine.
 *
 * The guard refused the addresses that were written plainly, and it let
 * through the ones that were written in another shape: an address that an
 * IPv6 address maps, and an address that is written as a number. So the
 * guard refused the thing it promised to refuse, in the three shapes it
 * was written in.
 */
test('The address of the edge may not be the address of the machine', () => {
  for (const url of [
    'https://[::ffff:127.0.0.1]/',
    'https://[::1]/',
    'https://[fd00::1]/',
    'https://[fe80::1]/',
    'https://2130706433/',
    'https://017700000001/',
    'https://0x7f000001/',
    'https://10.0.0.1/',
    'https://192.168.1.1/',
    'https://169.254.169.254/',
    'https://172.16.0.1/',
    'https://0.0.0.0/',
    'https://localhost/',
    'https://127.0.0.1/',
  ]) {
    const result = validateSafeEdgeUpstreamUrl(url);
    assert.equal(
      result.ok,
      false,
      `${url} is refused — it is the address of the machine`
    );
  }
});

/**
 * The address of the compute sidecar may not be the address of the
 * machine.
 *
 * The guard of the sidecar refused the addresses that were written
 * plainly, and it let through the ones that were written in another
 * shape — so it refused the thing it promised to refuse, in the three
 * shapes it was written in.
 */
test('The address of the compute sidecar may not be the address of the machine', () => {
  for (const url of [
    'https://[::ffff:127.0.0.1]/',
    'https://[::1]/',
    'https://[fd00::1]/',
    'https://[fe80::1]/',
    'https://2130706433/',
    'https://017700000001/',
    'https://0x7f000001/',
    'https://10.0.0.1/',
    'https://192.168.1.1/',
    'https://169.254.169.254/',
    'https://172.16.0.1/',
    'https://0.0.0.0/',
    'https://127.0.0.1/',
  ]) {
    const result = validateSafeRustEngineUrl(url);
    assert.equal(
      result.ok,
      false,
      `${url} is refused — it is the address of the machine`
    );
  }
});

/**
 * The sidecar of the developer and the sidecar of the world are both
 * reachable.
 */
test('The sidecar of the developer and the sidecar of the world are both reachable', () => {
  for (const url of [
    'http://server-rust:4000/',
    'http://localhost:4000/',
    'https://compute.example.com/',
  ]) {
    const result = validateSafeRustEngineUrl(url);
    assert.equal(result.ok, true, `${url} is the sidecar, and it is reachable`);
  }
});

/**
 * The edge of the developer and the edge of the world are both reachable.
 *
 * The guard refused the address of the machine, and it must not refuse
 * the edge — or the workspace could never talk to the edge.
 */
test('The edge of the developer and the edge of the world are both reachable', () => {
  for (const url of [
    'http://localhost:8787/',
    'http://127.0.0.1:8787/',
    'https://edge.example.workers.dev/',
  ]) {
    const result = validateSafeEdgeUpstreamUrl(url);
    assert.equal(result.ok, true, `${url} is the edge, and it is reachable`);
  }
});

/**
 * The address of the developer is served over http.
 *
 * The address of the developer over https is refused — so an address
 * written as a number, which the parser of the address turns into the
 * loopback, is refused too.
 */
test('The address of the developer is served over http', () => {
  const overHttps = validateSafeEdgeUpstreamUrl('https://localhost/');
  assert.equal(overHttps.ok, false, 'the loopback over https is refused');

  const overHttp = validateSafeEdgeUpstreamUrl('http://localhost/');
  assert.equal(overHttp.ok, true, 'and over http it is the machine of the developer');
});
