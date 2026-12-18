import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftWasmBackendHost } from '../../apps/api/src/plugins/wasmRuntimeHost.ts';
import { buildCraftWasmBinary } from '../../packages/kernel/src/wasmAbi.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const HOST = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'wasmRuntimeHost.ts');

/**
 * The bytes of a module whose call loops for ever.
 *
 * The call of the module is made in the thread of the server — so a
 * module that loops for ever held the whole server with it: every route
 * of the workspace stopped answering, and the only way out was to end
 * the process. And a module that was uploaded is not trusted — so
 * anybody who could reach the upload route could end the server with a
 * few bytes.
 */
function moduleThatLoops(): Uint8Array {
  const base = buildCraftWasmBinary({
    pluginId: 'addon.looping',
    name: 'A module that loops',
    version: '1.0.0',
    abiVersion: 1,
    capabilities: 0,
    worldSlug: null,
  });

  // The code of the call of the module is replaced by a loop.
  //
  // The code is "local.get 0, local.get 1, call 0" — and it is replaced
  // by "loop, br 0, end", which never ends. The byte that is left over
  // is a drop, so the length of the code stays the same.
  const code = [0x20, 0x00, 0x20, 0x01, 0x10, 0x00];
  const looping = [0x03, 0x40, 0x0c, 0x00, 0x0b, 0x00];
  const out = new Uint8Array(base.length);
  out.set(base);

  const at = out.findIndex((_, i) => code.every((byte, k) => out[i + k] === byte));
  assert.notEqual(at, -1, 'the code of the call is in the module');
  out.set(looping, at);
  assert.ok(
    WebAssembly.validate(out),
    'the module that loops for ever is a module the engine accepts'
  );
  return out;
}

/**
 * A module that was uploaded is given a deadline.
 *
 * So a module that loops for ever is ended, and the server keeps
 * answering.
 */
test('A module that was uploaded is given a deadline', { timeout: 30_000 }, async () => {
  const host = new CraftWasmBackendHost();
  const wasmBytes = moduleThatLoops();

  await host.registerVerifiedModule('addon.looping', wasmBytes, await digestOf(wasmBytes), {
    trusted: false,
  });

  const started = Date.now();
  await assert.rejects(
    () => host.invokeModuleIntent('addon.looping', 101, 0),
    /did not answer within|not answer/,
    'the module that loops for ever is ended'
  );
  const elapsed = Date.now() - started;
  assert.ok(
    elapsed < 30_000,
    `the module was ended in a moment: ${elapsed}ms`
  );
});

/**
 * The call of a module is made in a thread of its own.
 *
 * And the thread is ended whether the call answered or not — so a module
 * that loops for ever leaves nothing running.
 *
 * And every module is given the thread — not only the ones that were
 * uploaded. The module of the catalogue used to be called in the thread
 * of the server, so a module of the catalogue could hold the whole
 * server with it as well.
 */
test('The call of a module is made in a thread of its own', () => {
  const host = fs.readFileSync(HOST, 'utf8');

  assert.match(
    host,
    /const WASM_DISPATCH_TIMEOUT_MS = [\d_]+;/,
    'the module is given a deadline'
  );
  assert.match(
    host,
    /new Worker\(WASM_DISPATCH_WORKER_SOURCE, \{\s*eval: true,/,
    'and the thread is written where it is used — so it is read the same way everywhere'
  );
  assert.match(
    host,
    /worker\.terminate\(\)/,
    'and the thread is ended'
  );

  // Every module is called in the thread — there is no making of a
  // module in the thread of the server any more.
  assert.doesNotMatch(
    host,
    /handle\.dispatchIntent\(opcode, arg\)/,
    'no module is called in the thread of the server'
  );
  assert.doesNotMatch(
    host,
    /instantiateCraftWasmBytes/,
    'no module is made in the thread of the server'
  );
  assert.match(
    host,
    /await this\.runInWorker\(\{/,
    'and the call of every module goes through the thread'
  );
  assert.match(
    host,
    /await this\.inspectInThread\(moduleBytes\)/,
    'and so does the making of it'
  );
});

async function digestOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
