import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeWasmBase64 } from '@craft/kernel';
import { createCraftFastifyApp } from './index.ts';
import { CraftWasmBackendHost } from './plugins/wasmRuntimeHost.ts';
import { getMarketplaceArtifact } from './plugins/marketplaceCatalog.ts';

test('Cold-start Fastify server boots in Solo Local mode and allows local mutations', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  try {
    const bootRes = await app.inject({
      method: 'GET',
      url: '/api/bootstrap?workspaceId=ws-studio-zero',
    });
    assert.equal(bootRes.statusCode, 200);
    const boot = bootRes.json();
    // The mode says whether a password has been set — and not whether
    // the auth is mounted, because the auth of the workspace is always
    // there.
    //
    // It used to say that the auth was not mounted — so a workspace that
    // HAD been claimed still said it was the workspace of one operator
    // on one machine, and every route of it answered whoever asked.
    assert.equal(boot.identity.mode, 'solo-local');
    assert.equal(boot.identity.claimed, false);
    assert.equal(boot.identity.authPluginInstalled, true);
    // The demo operators are there — the auth of the workspace is always
    // there, and they are what the operator of one machine signs in as.
    assert.ok(Array.isArray(boot.demoUsers), 'the demo operators are offered');
    assert.deepEqual(boot.settings.enabledWorlds, ['mission-yard', 'bazaar']);

    // The sign-in answers — and it refuses the wrong password, because
    // the auth of the workspace is there.
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'mina@craft.studio', password: 'password123' },
    });
    assert.notEqual(loginRes.statusCode, 404, 'the auth of the workspace answers');
    assert.notEqual(loginRes.statusCode, 200, 'and it refuses the wrong password');

    // Solo Local mutations work seamlessly without login
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'mission-yard',
        title: 'Solo Local Kickoff Task',
        priority: 'high',
      },
    });
    assert.equal(createRes.statusCode, 201);
    assert.equal(createRes.json().item.title, 'Solo Local Kickoff Task');
  } finally {
    await app.close();
    db.close();
  }
});

test('Bazaar WASM Component verification, integrity rejection, and capability-gated execution', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  try {
    // 1. Fetch verified WASM bundle for Bazaar starter plugin
    const bundleRes = await app.inject({
      method: 'GET',
      url: '/api/plugins/addon.bazaar/wasm/bundle',
    });
    assert.equal(bundleRes.statusCode, 200);
    const bundle = bundleRes.json();
    assert.equal(bundle.pluginId, 'addon.bazaar');
    const decoded = decodeWasmBase64(bundle.wasmBase64);
    const bytes = new Uint8Array(decoded.byteLength);
    bytes.set(decoded);
    assert.equal(WebAssembly.validate(bytes), true);

    // 2. Host rejects tampered WASM bytes on SHA-256 check
    const host = new CraftWasmBackendHost();
    const tampered = new Uint8Array(bytes.byteLength);
    tampered.set(bytes);
    tampered[tampered.length - 1] ^= 0xff;
    await assert.rejects(
      host.registerVerifiedModule('addon.bazaar', tampered, bundle.sha256),
      /SHA-256 integrity verification failed/
    );

    // 3. Execute authorized WASM syscall opcode 201 (ORM Read)
    const invokeRes = await app.inject({
      method: 'POST',
      url: '/api/plugins/addon.bazaar/wasm/invoke',
      payload: { opcode: 201, workspaceId: 'ws-studio-zero' },
    });
    assert.equal(invokeRes.statusCode, 200);
    const invoked = invokeRes.json();
    assert.equal(invoked.pluginId, 'addon.bazaar');
    assert.equal(invoked.syscall.authorized, true);
    assert.ok(invoked.resultCode >= 0);
    assert.equal(invoked.descriptor.view.kind, 'panel');

    // 4. Reject unauthorized ORM write syscall (opcode 301) on auth.local (lacks ORM_WRITE cap)
    const authArtifact = getMarketplaceArtifact('auth.local');
    assert.ok(authArtifact);
    const authBytes = new Uint8Array(authArtifact.wasmBytes.byteLength);
    authBytes.set(authArtifact.wasmBytes);
    assert.equal(WebAssembly.validate(authBytes), true);

    await host.registerVerifiedModule('auth.local', authBytes, authArtifact.sha256);
    const denied = await host.invokeModuleIntent('auth.local', 301, 0);
    assert.equal(denied.syscall.authorized, false);
    assert.equal(denied.resultCode, -403);
  } finally {
    await app.close();
    db.close();
  }
});

test('Installing auth.local + First-Run Admin Claim enforces fail-closed 401/403 RBAC', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  try {
    // Install auth.local from Bazaar Marketplace
    const installRes = await app.inject({
      method: 'POST',
      url: '/api/marketplace/install',
      payload: { pluginId: 'auth.local', workspaceId: 'ws-studio-zero' },
    });
    assert.equal(installRes.statusCode, 201);
    // The mode says whether a password has been set — and the workspace
    // has not been claimed yet, so it is the workspace of one operator
    // on one machine.
    assert.equal(installRes.json().identity.mode, 'solo-local');
    assert.equal(installRes.json().identity.claimed, false);

    // Claim First-Run Admin
    const claimRes = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: {
        email: 'admin@craft.studio',
        name: 'Craft Admin',
        password: 'super-secure-admin-pass',
      },
    });
    assert.equal(claimRes.statusCode, 201);
    const claimBody = claimRes.json();
    assert.ok(claimBody.token);
    assert.equal(claimBody.user.role, 'Admin');
    // And now that it has been claimed, the mode is the mode of the
    // auth — so the routes of the workspace ask who the caller is.
    assert.equal(claimBody.identity.mode, 'auth-plugin');
    assert.equal(claimBody.identity.claimed, true);
    assert.equal(claimBody.identity.claimed, true);

    // Second claim attempt fails closed with 409 Conflict
    const secondClaim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: {
        email: 'second@craft.studio',
        name: 'Second',
        password: 'another-secure-password',
      },
    });
    assert.equal(secondClaim.statusCode, 409);
    assert.equal(secondClaim.json().code, 'ALREADY_CLAIMED');

    // Demo login is disabled once claimed
    const demoRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-taro' },
    });
    assert.equal(demoRes.statusCode, 400);

    // Unauthenticated mutation now fails closed with 401
    const unauthCreate = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'mission-yard',
        title: 'Blocked Unauth Task',
      },
    });
    assert.equal(unauthCreate.statusCode, 401);
    assert.equal(unauthCreate.json().code, 'AUTH_REQUIRED');

    // Authenticated Admin mutation succeeds with 201
    const authCreate = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      headers: { authorization: `Bearer ${claimBody.token}` },
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'mission-yard',
        title: 'Authenticated Admin Task',
      },
    });
    assert.equal(authCreate.statusCode, 201);
  } finally {
    await app.close();
    db.close();
  }
});

test('Bazaar Marketplace installs World plugin, syncs ORM tables, purges on uninstall, and reinstalls cleanly', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  try {
    // Install Signal Tower World plugin
    const install1 = await app.inject({
      method: 'POST',
      url: '/api/marketplace/install',
      payload: { pluginId: 'addon.signal_tower', workspaceId: 'ws-studio-zero' },
    });
    assert.equal(install1.statusCode, 201);
    assert.equal(db.kernel.hasAddon('addon.signal_tower'), true);

    // Pre-bound Signal Tower plugin endpoint now responds 200
    const statusRes = await app.inject({
      method: 'GET',
      url: '/api/ai/status',
    });
    assert.equal(statusRes.statusCode, 200);
    assert.ok(statusRes.json().model);

    // Uninstall with purgeData drops its table and unmounts the plugin
    const uninstallRes = await app.inject({
      method: 'DELETE',
      url: '/api/marketplace/addon.signal_tower?purgeData=true&workspaceId=ws-studio-zero',
    });
    assert.equal(uninstallRes.statusCode, 200);
    assert.equal(db.kernel.hasAddon('addon.signal_tower'), false);

    // An uninstalled plugin answers 501 PLUGIN_NOT_INSTALLED.
    //
    // The capability is missing — not one record of it — so the answer is
    // a 501, and the code stays so a client can still tell which
    // capability is missing.
    const dormantRes = await app.inject({
      method: 'GET',
      url: '/api/ai/status',
    });
    assert.equal(dormantRes.statusCode, 501);
    assert.equal(dormantRes.json().code, 'PLUGIN_NOT_INSTALLED');

    // Reinstall succeeds cleanly without duplicate Fastify route error
    const install2 = await app.inject({
      method: 'POST',
      url: '/api/marketplace/install',
      payload: { pluginId: 'addon.signal_tower', workspaceId: 'ws-studio-zero' },
    });
    assert.equal(install2.statusCode, 201);
    assert.equal(db.kernel.hasAddon('addon.signal_tower'), true);

    const statusRes2 = await app.inject({
      method: 'GET',
      url: '/api/ai/status',
    });
    assert.equal(statusRes2.statusCode, 200);
  } finally {
    await app.close();
    db.close();
  }
});
