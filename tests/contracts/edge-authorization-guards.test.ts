import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  redirectUriAllowed,
  validateRedirectUri,
} from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const CONTRACT = path.join(ROOT, 'contracts', 'control-plane.json');

/**
 * The code of an authorization must not be handed to a stranger.
 *
 * The scheme of the redirect was checked, and the scheme alone — so any
 * address that spoke https could receive the code of the authorization of
 * any client. The contract registers the redirect of every client, and
 * the check is that one now.
 */
test('A redirect has to be the one the contract registers', () => {
  // The scheme alone is not enough.
  assert.equal(
    validateRedirectUri('https://attacker.example/steal'),
    true,
    'the scheme of the address of a stranger is fine on its own'
  );

  // The redirect of the contract is accepted.
  assert.equal(
    redirectUriAllowed('craft-web-os', 'http://localhost:3000/auth/callback'),
    true,
    'the redirect that the contract registers is accepted'
  );
  assert.equal(
    redirectUriAllowed('craft-mobile-tauri', 'craft://callback'),
    true,
    'the redirect of the mobile client is accepted'
  );

  // The address of a stranger is not.
  assert.equal(
    redirectUriAllowed('craft-web-os', 'https://attacker.example/steal'),
    false,
    'the address of a stranger is refused'
  );
  assert.equal(
    redirectUriAllowed('craft-mobile-tauri', 'http://localhost:3000/auth/callback'),
    false,
    'the redirect of another client is refused'
  );
  assert.equal(
    redirectUriAllowed('craft-web-os', 'http://localhost:3000/auth/callback/../evil'),
    false,
    'a redirect that only looks like the registered one is refused'
  );
  assert.equal(
    redirectUriAllowed('not-a-client', 'http://localhost:3000/auth/callback'),
    false,
    'a client that is not known has no redirect'
  );
});

test('The route of the authorization checks the redirect of the client', () => {
  const source = fs.readFileSync(WORKER, 'utf8');

  assert.match(
    source,
    /redirectUriAllowed\(body\.clientId, body\.redirectUri\)/,
    'the route checks the redirect against the client'
  );
});

/**
 * The introspection of a token is an oracle.
 *
 * Anybody who had seen a token could learn whether it was still good and
 * who it belonged to. The Go control plane refuses it outright, and the
 * two planes must agree.
 */
test('The introspection of a token is asked by a role that may ask', () => {
  const source = fs.readFileSync(WORKER, 'utf8');

  const start = source.indexOf("url.pathname === '/oauth/introspect'");
  assert.ok(start !== -1, 'the introspection is there');
  const block = source.slice(start, start + 1600);

  assert.match(block, /resolveCaller\(/, 'the caller is resolved');
  assert.match(block, /401/, 'a caller that cannot be identified is refused');
  assert.match(
    block,
    /\['Admin', 'Director', 'SecOps'\]\.includes\(caller\.role\)/,
    'only a role that may look at the sessions may ask'
  );
  assert.match(block, /403/, 'a caller without the role is refused');
});

/**
 * The payload of one workspace must not reach the subscriber of another.
 *
 * A workspace that was not named reached every endpoint of the
 * workspace, so the payload of one workspace was handed to the
 * subscriber of another one.
 */
test('The dispatch only reaches the endpoints of the workspace it names', () => {
  const core = fs.readFileSync(CORE, 'utf8');
  const worker = fs.readFileSync(WORKER, 'utf8');

  assert.match(
    core,
    /ep\.workspaceId === workspaceId/,
    'the endpoints are of the workspace that is named'
  );
  assert.match(
    worker,
    /ep\.workspaceId === workspaceId/,
    'the endpoints are of the workspace that is named'
  );
});

test('The contract registers the redirect of every client', () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACT, 'utf8')) as {
    oidc: {
      clients: Array<{ clientId: string; redirectUris?: string[] }>;
    };
  };

  for (const client of contract.oidc.clients) {
    assert.ok(
      (client.redirectUris ?? []).length > 0,
      `the client '${client.clientId}' registers a redirect`
    );
  }
});

/**
 * Every client of the workspace uses a redirect the contract registers.
 *
 * The coding agent used an address that nothing listens on and that the
 * contract does not register — so the control plane refused the
 * authorization and the agent could never sign in.
 */
test('Every client of the workspace uses a registered redirect', () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACT, 'utf8')) as {
    oidc: { clients: Array<{ clientId: string; redirectUris?: string[] }> };
  };

  const agent = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'index.ts');
  const source = fs.readFileSync(agent, 'utf8');

  const match = /const redirectUri = '([^']+)'/.exec(source);
  assert.ok(match, 'the coding agent names its redirect');
  const redirectUri = match?.[1] ?? '';

  const client = contract.oidc.clients.find(
    (entry) => entry.clientId === 'craft-coding-agent-tui'
  );
  assert.ok(client, 'the coding agent is a client of the contract');
  assert.ok(
    (client?.redirectUris ?? []).includes(redirectUri),
    `the redirect '${redirectUri}' is one the contract registers for the coding agent`
  );
});
