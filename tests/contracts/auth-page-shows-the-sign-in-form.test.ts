import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The page of the sign-in shows the form of the sign-in.
 *
 * The state of the identity of the workspace was read out of the
 * payload of the start — and that payload is behind the gate of the
 * sign-in. So a person who had not signed in was told the workspace was
 * in solo-local mode, and the page of the sign-in showed "Solo Local
 * Mode Active" with a button to install the plugin of the sign-in — on
 * a workspace where the plugin was already installed and the operator
 * was already there.
 *
 * So the form of the sign-in was never shown. And the operator could
 * not sign in from the browser at all — the workspace was read-only to
 * every person who had not signed in, and there was no way to sign in.
 *
 * So the state of the identity is asked of the route that answers it to
 * everybody — and the form of the sign-in is shown when the workspace
 * has an operator.
 */

/**
 * The source of the shell of the interface.
 */
function shellSource(): string {
  return fs.readFileSync(path.join(ROOT, 'apps', 'web', 'src', 'App.tsx'), 'utf8');
}

test('The state of the identity is asked of the route that answers it to everybody', () => {
  const source = shellSource();

  // The route of the state of the identity is open — it says what the
  // workspace is, and not what the caller may see. So it is the one
  // that can answer BEFORE anybody has signed in.
  assert.match(
    source,
    /craftApi\.getAuthStatus\(\)/,
    'the interface asks the route of the state of the identity'
  );

  // And the answer of it is used when the payload of the start has
  // none — because the payload of the start is behind the gate of the
  // sign-in.
  assert.match(
    source,
    /bootstrapQuery\.data\?\.identity\s*\?\?\s*\n?\s*authStatusQuery\.data\s*\?\?\s*\n?\s*DEFAULT_IDENTITY_STATUS/,
    'the state of the identity comes from the open route when the payload of the start has none'
  );
});

test('The state of the identity is not read out of the payload of the start alone', () => {
  const source = shellSource();

  // The payload of the start is behind the gate of the sign-in — so
  // reading the state of the identity out of it alone means that a
  // person who has not signed in never learns that the workspace has
  // an operator.
  assert.doesNotMatch(
    source,
    /bootstrapQuery\.data\?\.identity\s*\?\?\s*DEFAULT_IDENTITY_STATUS/,
    'the state of the identity must not come from the payload of the start alone — that payload is behind the gate of the sign-in'
  );
});

test('The route of the state of the identity answers everybody', () => {
  // The route itself — and not only the interface that calls it. A
  // route that is behind the gate of the sign-in cannot answer the
  // question of whether the workspace has an operator, because the
  // person who asks it is the one who has not signed in.
  const router = fs.readFileSync(path.join(ROOT, 'apps', 'api', 'src', 'ormRouter.ts'), 'utf8');

  const route = /fastify\.get\('\/api\/auth\/status',([^)]*)\)/.exec(router);
  assert.ok(route, 'the route of the state of the identity is there');

  assert.doesNotMatch(
    route[1],
    /enforceReadAuth|enforceMutationAuth|resolveCaller|preHandler/,
    `the route of the state of the identity answers everybody — it says what the workspace is, and not what the caller may see: ${route[1]}`
  );
});

test('The panel of the sign-in shows the form when the workspace has an operator', () => {
  const panel = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'features', 'marketplace', 'AuthPluginPanel.tsx'),
    'utf8'
  );

  // The panel of the solo-local mode is shown ONLY when the workspace
  // has no operator — because the mode of a workspace that has an
  // operator and that says it is in solo-local mode is a lie.
  assert.match(
    panel,
    /identityStatus\.mode === 'solo-local' && !identityStatus\.claimed/,
    'the panel of the solo-local mode is shown only when the workspace has no operator'
  );

  // And the answer of the claim carries the person to the form of the
  // sign-in — because the claim is single-use, and the person who
  // comes back to a workspace that has an operator is told to sign in.
  assert.match(
    panel,
    /ALREADY_CLAIMED/,
    'the answer of the claim carries the person to the form of the sign-in'
  );
  assert.match(
    panel,
    /setSignInIsTheWay\(true\)/,
    'and the form of the sign-in is what it shows then'
  );
});

test('The form of the sign-in is not dead code', () => {
  const source = shellSource();

  // The handlers of the sign-in are handed to the panel — and a
  // handler that is handed to nothing is a form that does nothing.
  for (const handler of ['signInPassword', 'signInDemo', 'registerAccount']) {
    assert.match(
      source,
      new RegExp(handler),
      `the handler ${handler} is there`
    );
  }
});
