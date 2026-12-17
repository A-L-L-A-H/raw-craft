import type { FastifyInstance } from 'fastify';
import { createCraftFastifyApp } from '../../../apps/api/src/index.ts';
import type { CraftDatabase } from '../../../apps/api/src/db.ts';

/**
 * The workspace that has been claimed.
 *
 * The workspace of one operator on one machine is open — and it is open
 * while nobody has claimed it. So a gate that asks whether a route
 * REFUSES a caller that says nothing has to ask it of a workspace that
 * has been claimed.
 *
 * It used to be asked of a workspace that had not been claimed — and it
 * failed, because the workspace of one operator answers everybody.
 *
 * So the helper here boots a workspace that HAS been claimed, and gives
 * the token of its administrator.
 */
export interface ClaimedWorkspace {
  app: FastifyInstance;
  db: CraftDatabase;
  /** The token of the administrator of the workspace. */
  token: string;
  /** The headers that name the administrator. */
  auth: Record<string, string>;
}

export async function claimedWorkspace(
  options: {
    dbPath?: string;
    installPlugins?: string[];
    kernel?: Parameters<typeof createCraftFastifyApp>[0] extends { kernel?: infer K } ? K : never;
  } = {}
): Promise<ClaimedWorkspace> {
  const { app, db } = await createCraftFastifyApp({
    dbPath: options.dbPath ?? ':memory:',
    serveWeb: false,
    installAuth: true,
    ...(options.installPlugins ? { installPlugins: options.installPlugins } : {}),
    ...(options.kernel ? { kernel: options.kernel } : {}),
  });

  await app.ready();

  const claim = await app.inject({
    method: 'POST',
    url: '/api/auth/claim-admin',
    payload: {
      email: 'owner@craft.dev',
      name: 'Owner',
      password: 'supersecret1',
    },
  });
  if (claim.statusCode !== 201) {
    throw new Error(`the administrator could not be claimed: ${claim.statusCode} ${claim.body}`);
  }

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'owner@craft.dev', password: 'supersecret1' },
  });
  if (login.statusCode !== 200) {
    throw new Error(`the administrator could not sign in: ${login.statusCode} ${login.body}`);
  }

  const { token } = login.json() as { token: string };
  return { app, db, token, auth: { authorization: `Bearer ${token}` } };
}
