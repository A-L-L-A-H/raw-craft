import {
  buildCraftWasmBinary,
  WASM_CAPABILITY_IDENTITY,
  WASM_CAPABILITY_UI_RENDER,
  type AddonDefinition,
  type CraftWasmDescriptor,
} from '@craft/kernel';
import { CraftAuthService } from '../authService.ts';
import type { IdentityProvider } from '../identityProvider.ts';
import type { CraftDatabase } from '../db.ts';
import { computeWasmSha256Hex } from './wasmRuntimeHost.ts';

export const LOCAL_AUTH_PLUGIN_ID = 'auth.local';

export const LOCAL_AUTH_ADDON_MANIFEST: AddonDefinition = {
  id: LOCAL_AUTH_PLUGIN_ID,
  name: 'Local Scrypt Auth & RBAC',
  version: '1.0.0',
  depends: ['craft.base'],
  layoutPreset: 'main-rail',
  hooks: {
    routePrefix: '/api/auth',
    subscribedEvents: ['auth:claimed', 'auth:login', 'auth:logout'],
  },
  slots: [
    {
      id: 'bazaar-auth-gate',
      worldSlug: 'bazaar',
      placement: 'context-rail',
      label: 'Identity Gate (auth.local)',
      rendererKey: 'auth.plugin-panel',
      order: 5,
      badgeText: 'WASM',
    },
  ],
};

export function buildLocalAuthWasmArtifact(): {
  descriptor: CraftWasmDescriptor;
  wasmBytes: Uint8Array;
  sha256: string;
} {
  const descriptor: CraftWasmDescriptor = {
    abiVersion: 1,
    pluginId: LOCAL_AUTH_PLUGIN_ID,
    name: 'Local Scrypt Auth & RBAC',
    version: '1.0.0',
    kind: 'system-auth',
    worldSlug: null,
    summary:
      'Optional identity module providing First-Run Admin Claim, salted scrypt password hashing, Bearer session verification, and fail-closed RBAC.',
    capabilities: WASM_CAPABILITY_UI_RENDER | WASM_CAPABILITY_IDENTITY,
    intents: [
      {
        intent: 'verify_identity_module',
        opcode: 501,
        label: 'Verify Auth WASM Module',
        description: 'Validates cryptographic identity policy & ABI inside WebAssembly sandbox.',
      },
    ],
    view: {
      kind: 'panel',
      title: 'Local Auth & RBAC Component (WASM)',
      subtitle: 'Salted scrypt credential verification · Fail-closed once Admin is claimed',
      badge: 'WASM ABI v1',
      children: [
        {
          kind: 'metric-strip',
          metrics: [
            { label: 'Hash Algorithm', value: 'scrypt-N16384', accent: 'acid' },
            { label: 'Token Storage', value: 'In-Memory Bearer', accent: 'signal' },
            { label: 'Failure Mode', value: 'Fail-Closed 401/403', accent: 'ink' },
          ],
        },
        {
          kind: 'kv-list',
          items: [
            { key: 'Plugin ID', value: LOCAL_AUTH_PLUGIN_ID },
            { key: 'Managed Tables', value: 'craft_users, craft_sessions, craft_auth_meta' },
            { key: 'Admin Claim Policy', value: 'Single-use transactional lock (409 after claim)' },
          ],
        },
        {
          kind: 'button',
          label: 'Run WASM Identity Integrity Check',
          intent: 'verify_identity_module',
          opcode: 501,
          variant: 'acid',
        },
      ],
    },
  };

  const wasmBytes = buildCraftWasmBinary(descriptor);
  const sha256 = computeWasmSha256Hex(wasmBytes);
  return { descriptor, wasmBytes, sha256 };
}

export function mountLocalAuthPlugin(
  db: CraftDatabase,
  options: { seedDemoOperators?: boolean } = {}
): CraftAuthService {
  const authService = new CraftAuthService(db.raw, {
    seedDemoOperators: options.seedDemoOperators ?? true,
  });

  const provider: IdentityProvider = {
    pluginId: LOCAL_AUTH_PLUGIN_ID,
    label: 'Local Scrypt Auth',
    isClaimed: () => authService.isClaimed(),
    getSessionUser: (token) => authService.getSessionUser(token),
    listDemoUsers: () => authService.listDemoUsers(),
  };

  db.kernel.registerAddon(LOCAL_AUTH_ADDON_MANIFEST, { replace: true });
  db.attachAuthService(authService, provider);
  return authService;
}

export function unmountLocalAuthPlugin(db: CraftDatabase, purgeData = false): void {
  db.kernel.unregisterAddon(LOCAL_AUTH_PLUGIN_ID);
  db.detachAuthService(purgeData);
}
