import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';
import { buildHostileWasmModule, wasmDigestHex } from './helpers/hostileWasm.ts';

/**
 * A module that is hostile does not take the server with it.
 *
 * The host of the modules made every module in the thread of the server
 * — so a module of a few hundred bytes could hold the whole server with
 * it: the upload of it never answered, every route of the workspace
 * stopped answering, and the only way out was to end the process.
 *
 * The gate boots the real server, offers it a module that is hostile,
 * and asks the server about its health afterwards. So the gate proves
 * the server survived — and if the gate hangs, the defect is back.
 *
 * The gate is given a deadline of its own, so a hang is a failure of the
 * gate and not a run that never ends.
 */

interface HostileCase {
  /** The name of the case, for the report of the failure. */
  name: string;
  /** The bytes of the module. */
  wasmBytes: Uint8Array;
  /**
   * Whether the module is refused when it is offered, or when it is
   * called.
   *
   * A module whose version loops for ever is refused when it is made —
   * and a module that loops only when the host listens is refused when
   * it is called.
   */
  refusedAt: 'upload' | 'invoke';
}

/**
 * The modules that are hostile, and how they are refused.
 */
const HOSTILE_CASES: HostileCase[] = [
  {
    name: 'a module whose version loops for ever',
    wasmBytes: buildHostileWasmModule({
      pluginId: 'addon.hostile.looping.abi',
      loopingAbiVersion: true,
    }),
    refusedAt: 'upload',
  },
  {
    name: 'a module that loops for ever when the host listens',
    wasmBytes: buildHostileWasmModule({
      pluginId: 'addon.hostile.listening',
      loopsWhenTheHostListens: true,
    }),
    refusedAt: 'upload',
  },
  {
    name: 'a module whose call loops for ever',
    wasmBytes: buildHostileWasmModule({
      pluginId: 'addon.hostile.looping.dispatch',
      loopingDispatch: true,
    }),
    refusedAt: 'invoke',
  },
  {
    name: 'a module that declares a memory of thirty thousand pages',
    wasmBytes: buildHostileWasmModule({
      pluginId: 'addon.hostile.huge.memory',
      memoryMinPages: 30000,
    }),
    refusedAt: 'upload',
  },
  {
    name: 'a module that may grow its memory to sixty thousand pages',
    wasmBytes: buildHostileWasmModule({
      pluginId: 'addon.hostile.grow.memory',
      growMemory: true,
    }),
    refusedAt: 'upload',
  },
];

/**
 * The bytes of every module are a module the engine accepts.
 *
 * So a refusal is a refusal of the host, and not of a broken binary.
 */
test('The bytes of every hostile module are a module the engine accepts', () => {
  for (const hostile of HOSTILE_CASES) {
    assert.ok(
      WebAssembly.validate(hostile.wasmBytes),
      `the bytes of ${hostile.name} are a module the engine accepts`
    );
    assert.ok(
      hostile.wasmBytes.byteLength < 1024,
      `the bytes of ${hostile.name} are a few hundred of them`
    );
  }
});

/**
 * The server survives every module that is hostile.
 *
 * The module is offered to the real server through the route an uploader
 * would use, and the health of the server is asked about afterwards.
 */
test('The server survives every module that is hostile', { timeout: 120_000 }, async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    assert.equal(loginRes.statusCode, 200);
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    for (const hostile of HOSTILE_CASES) {
      const pluginId = readPluginId(hostile.wasmBytes);
      const digest = wasmDigestHex(hostile.wasmBytes);

      // The health before — so a failure of the server is known to be
      // one of the modules, and not a server that was never up.
      const healthBefore = await app.inject({ method: 'GET', url: '/api/health' });
      assert.equal(healthBefore.statusCode, 200, 'the server is up before the module');

      const uploadRes = await app.inject({
        method: 'POST',
        url: '/api/marketplace/upload',
        headers: authHeaders,
        payload: {
          pluginId,
          name: 'A hostile module',
          version: '1.0.0',
          wasmBase64: Buffer.from(hostile.wasmBytes).toString('base64'),
          sha256: digest,
        },
      });

      if (hostile.refusedAt === 'upload') {
        assert.notEqual(
          uploadRes.statusCode,
          201,
          `${hostile.name} was refused when it was offered: ${uploadRes.body.slice(0, 200)}`
        );
        assert.equal(
          uploadRes.statusCode,
          400,
          `${hostile.name} was refused with a refusal: ${uploadRes.body.slice(0, 200)}`
        );
      } else {
        assert.equal(
          uploadRes.statusCode,
          201,
          `${hostile.name} was offered: ${uploadRes.body.slice(0, 200)}`
        );
      }

      // The call of the module — and the answer of it is a refusal.
      const invokeRes = await app.inject({
        method: 'POST',
        url: `/api/plugins/${pluginId}/wasm/invoke`,
        headers: authHeaders,
        payload: { opcode: 101, workspaceId: 'ws-studio-zero' },
      });
      assert.notEqual(
        invokeRes.statusCode,
        200,
        `${hostile.name} did not answer the call: ${invokeRes.body.slice(0, 200)}`
      );

      // And the server is still there. This is the gate.
      const healthAfter = await app.inject({ method: 'GET', url: '/api/health' });
      assert.equal(
        healthAfter.statusCode,
        200,
        `the server is still answering after ${hostile.name}`
      );

      // And the route that reads the state of the workspace answers too.
      const metaRes = await app.inject({ method: 'GET', url: '/api/meta' });
      assert.equal(
        metaRes.statusCode,
        200,
        `the workspace is still there after ${hostile.name}`
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The right of a module is the one the server gave it.
 *
 * The answer of the call used to report the right the module claimed for
 * itself — so a module that was uploaded said it had the right to write
 * the workspace and to publish on the bus, while the bundle of the same
 * module said it had none. So the two answers of the server disagreed,
 * and the one of the call was the one that lied.
 */
test('The answer of a call reports the right the server gave, not the one the module claims', { timeout: 60_000 }, async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    assert.equal(loginRes.statusCode, 200);
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    // The module claims every right there is.
    const wasmBytes = buildHostileWasmModule({
      pluginId: 'addon.hostile.all.caps',
      capabilities: 0b11111,
    });
    const pluginId = readPluginId(wasmBytes);

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/marketplace/upload',
      headers: authHeaders,
      payload: {
        pluginId,
        name: 'A module that claims every right',
        version: '1.0.0',
        wasmBase64: Buffer.from(wasmBytes).toString('base64'),
        sha256: wasmDigestHex(wasmBytes),
      },
    });
    assert.equal(uploadRes.statusCode, 201, uploadRes.body);

    const invokeRes = await app.inject({
      method: 'POST',
      url: `/api/plugins/${pluginId}/wasm/invoke`,
      headers: authHeaders,
      payload: { opcode: 101, workspaceId: 'ws-studio-zero' },
    });
    assert.equal(invokeRes.statusCode, 200, invokeRes.body);
    const invoked = invokeRes.json() as {
      capabilities: number;
      declaredCapabilities?: number;
    };
    assert.equal(
      invoked.capabilities,
      0,
      'the answer of the call reports the right the server gave — which is none'
    );
    assert.equal(
      invoked.declaredCapabilities,
      0b11111,
      'and the claim of the module is shown as a claim, under a name of its own'
    );

    // The bundle of the same module says the same thing — so the two
    // answers of the server agree.
    const bundleRes = await app.inject({
      method: 'GET',
      url: `/api/plugins/${pluginId}/wasm/bundle`,
      headers: authHeaders,
    });
    assert.equal(bundleRes.statusCode, 200, bundleRes.body);
    const bundle = bundleRes.json() as { capabilities: number; declaredCapabilities?: number };
    assert.equal(
      bundle.capabilities,
      invoked.capabilities,
      'the two answers of the server say the same thing about the right of the module'
    );
    assert.equal(bundle.declaredCapabilities, 0b11111);

    // And the server is still there.
    const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(healthRes.statusCode, 200);
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The plugin a module names.
 *
 * The descriptor of the module sits in its memory, at the offset of 1024
 * — so it is read out of the bytes of the module, without running it.
 */
function readPluginId(wasmBytes: Uint8Array): string {
  const text = new TextDecoder().decode(wasmBytes);
  const at = text.indexOf('"pluginId"');
  assert.notEqual(at, -1, 'the module names a plugin');
  const start = text.indexOf('"', at + 10);
  const end = text.indexOf('"', start + 1);
  return text.slice(start + 1, end);
}
