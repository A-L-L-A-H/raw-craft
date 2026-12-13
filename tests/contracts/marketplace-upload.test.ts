import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildCraftWasmBinary,
  decodeWasmBase64,
  encodeWasmBase64,
  type CraftWasmDescriptor,
} from '@craft/kernel';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

const DESCRIPTOR: CraftWasmDescriptor = {
  abiVersion: 1,
  pluginId: 'addon.uploaded.third-party',
  name: 'Third Party Module',
  version: '1.0.0',
  kind: 'third-party',
  worldSlug: null,
  summary: 'A module that was built outside the workspace.',
  capabilities: 0,
  intents: [{ intent: 'noop', opcode: 101, label: 'No-op', description: 'Does nothing.' }],
  view: { kind: 'none' } as never,
};

function sha256Hex(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

/**
 * The Bazaar has to accept a module that was built elsewhere.
 *
 * It only knew the plugins that shipped with the workspace, so a third party
 * module could not be installed at all. The module is now offered as bytes
 * together with the digest of those bytes, and the digest is checked before
 * anything is loaded, so a module that was changed on the way here is
 * refused rather than run.
 */
test('An uploaded module is installed and its digest is checked', async () => {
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

    const wasmBytes = buildCraftWasmBinary(DESCRIPTOR);
    const digest = sha256Hex(wasmBytes);

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/marketplace/upload',
      headers: authHeaders,
      payload: {
        pluginId: DESCRIPTOR.pluginId,
        name: 'Third Party Module',
        version: '1.0.0',
        wasmBase64: encodeWasmBase64(wasmBytes),
        sha256: digest,
      },
    });
    assert.equal(uploadRes.statusCode, 201, uploadRes.body);

    const body = uploadRes.json() as {
      installed: { id: string; kind: string; sha256: string; source?: string };
      plugin: { pluginId: string; sha256: string; sizeBytes: number };
    };
    assert.equal(body.installed.id, DESCRIPTOR.pluginId);
    assert.equal(body.installed.kind, 'third-party');
    assert.equal(body.installed.source, 'upload');
    assert.equal(body.installed.sha256, digest);
    assert.equal(body.plugin.sizeBytes, wasmBytes.byteLength);

    // The module is in the host and it can be reached.
    const bundleRes = await app.inject({
      method: 'GET',
      url: `/api/plugins/${encodeURIComponent(DESCRIPTOR.pluginId)}/wasm/bundle`,
      headers: authHeaders,
    });
    assert.equal(bundleRes.statusCode, 200, bundleRes.body);
    const bundle = bundleRes.json() as { sha256: string; wasmBase64: string };
    assert.equal(bundle.sha256, digest);
    assert.deepEqual(
      Array.from(decodeWasmBase64(bundle.wasmBase64)),
      Array.from(wasmBytes),
      'the module that comes back is the one that was uploaded'
    );

    // The catalogue lists it, so the operator can see it.
    const catalogRes = await app.inject({
      method: 'GET',
      url: '/api/marketplace/catalog',
      headers: authHeaders,
    });
    assert.equal(catalogRes.statusCode, 200);
    const catalog = catalogRes.json() as {
      catalog: Array<{ id: string; kind: string; installed: boolean }>;
    };
    const listed = catalog.catalog.find((c) => c.id === DESCRIPTOR.pluginId);
    assert.ok(listed, 'the uploaded module is listed in the catalogue');
    assert.equal(listed!.kind, 'third-party');
    assert.equal(listed!.installed, true);
  } finally {
    await app.close();
    db.close();
  }
});

test('A module whose digest does not match is refused', async () => {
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
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    const wasmBytes = buildCraftWasmBinary(DESCRIPTOR);
    const wrongDigest = 'f'.repeat(64);

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/marketplace/upload',
      headers: authHeaders,
      payload: {
        pluginId: 'addon.uploaded.tampered',
        wasmBase64: encodeWasmBase64(wasmBytes),
        sha256: wrongDigest,
      },
    });
    assert.equal(uploadRes.statusCode, 400);
    assert.match(uploadRes.body, /SHA-256 mismatch/);

    // Nothing was installed.
    const installed = db.listInstalledPlugins();
    assert.equal(
      installed.some((p) => p.id === 'addon.uploaded.tampered'),
      false,
      'a module that failed its digest check is not installed'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('A shipped plugin cannot be replaced by an upload', async () => {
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
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    const wasmBytes = buildCraftWasmBinary({ ...DESCRIPTOR, pluginId: 'addon.mission_yard' });
    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/marketplace/upload',
      headers: authHeaders,
      payload: {
        pluginId: 'addon.mission_yard',
        wasmBase64: encodeWasmBase64(wasmBytes),
        sha256: sha256Hex(wasmBytes),
      },
    });
    assert.equal(uploadRes.statusCode, 409);
    assert.match(uploadRes.body, /shipped catalogue/);
  } finally {
    await app.close();
    db.close();
  }
});

test('An uploaded module survives a restart of the server', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-upload-'));
  const dbPath = path.join(tmpDir, 'upload.sqlite');

  try {
    const first = await createCraftFastifyApp({
      dbPath,
      serveWeb: false,
      ...CONTRACT_TEST_SERVER_OPTIONS,
    });
    const loginRes = await first.app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    const wasmBytes = buildCraftWasmBinary(DESCRIPTOR);
    const digest = sha256Hex(wasmBytes);
    const uploadRes = await first.app.inject({
      method: 'POST',
      url: '/api/marketplace/upload',
      headers: authHeaders,
      payload: {
        pluginId: DESCRIPTOR.pluginId,
        wasmBase64: encodeWasmBase64(wasmBytes),
        sha256: digest,
      },
    });
    assert.equal(uploadRes.statusCode, 201, uploadRes.body);
    await first.app.close();
    first.db.close();

    // The second boot reads the module back and puts it into the host, so an
    // uploaded plugin is not lost when the server restarts.
    const second = await createCraftFastifyApp({
      dbPath,
      serveWeb: false,
      ...CONTRACT_TEST_SERVER_OPTIONS,
    });
    try {
      const loginRes2 = await second.app.inject({
        method: 'POST',
        url: '/api/auth/demo-login',
        payload: { userId: 'usr-mina' },
      });
      const authHeaders2 = { authorization: `Bearer ${loginRes2.json().token as string}` };

      const bundleRes = await second.app.inject({
        method: 'GET',
        url: `/api/plugins/${encodeURIComponent(DESCRIPTOR.pluginId)}/wasm/bundle`,
        headers: authHeaders2,
      });
      assert.equal(bundleRes.statusCode, 200, bundleRes.body);
      const bundle = bundleRes.json() as { sha256: string };
      assert.equal(bundle.sha256, digest);
    } finally {
      await second.app.close();
      second.db.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
