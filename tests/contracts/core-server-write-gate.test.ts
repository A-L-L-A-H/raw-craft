import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONTROLLERS = path.join(ROOT, 'apps', 'server', 'src', 'controllers');

/**
 * Every route of the core server that writes has to ask who the caller is.
 *
 * The data plane asks before it changes anything. The core server did not,
 * so every route that writes — the ORM, the workspaces, the Nexus, the work
 * items and the notifications — was open to anyone who could reach the
 * server, even though the data plane hands the caller's token over with
 * every request.
 */
test('Every route of the core server that writes passes the gate', () => {
  const files = fs
    .readdirSync(CONTROLLERS)
    .filter((f) => f.endsWith('.rs') && f !== 'mod.rs' && f !== 'gate.rs');

  // The routes that read, and the ones that are public by design.
  const publicHandlers = new Set([
    'demo_users',
    'demo_login',
    'register',
    'login',
    'logout',
    'me',
    'update_profile',
    'list_addons',
    'orm_search',
    'orm_models',
    'workspaces_list',
    'settings_get',
    'nexus_list',
    'work_items_list',
    'notifications_list',
    'health',
    'meta',
  ]);

  const offenders: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(path.join(CONTROLLERS, file), 'utf8');

    const re = /pub async fn ([a-z_]+)\(/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      const name = match[1];
      if (publicHandlers.has(name)) continue;

      const start = match.index;
      const end = source.indexOf(') -> Result<Response> {', start);
      if (end === -1) continue;

      const signature = source.slice(start, end);
      const body = source.slice(end, end + 500);

      // The gate is either the plain one or the one that also asks about
      // the world the route writes to.
      const gated = /refuse_unauthenticated\(|refuse_write\(/.test(body);
      if (!gated) {
        offenders.push(`${file}: ${name}`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `every route of the core server that writes has to ask who the caller is: ${offenders.join(', ')}`
  );
});

test('The core server reads the session the caller presents', () => {
  const gate = fs.readFileSync(path.join(CONTROLLERS, 'gate.rs'), 'utf8');

  assert.match(
    gate,
    /pub async fn resolve_caller/,
    'the gate reads the caller'
  );
  assert.match(gate, /auth::read_session/, 'the gate reads the session');
  assert.match(
    gate,
    /authorization/,
    'the gate reads the token the caller presents'
  );
  assert.match(
    gate,
    /AUTH_REQUIRED/,
    'the gate refuses with the code the client understands'
  );
});

test('The routes that read the core server are still open', () => {
  const files = fs
    .readdirSync(CONTROLLERS)
    .filter((f) => f.endsWith('.rs') && f !== 'mod.rs' && f !== 'gate.rs');

  const publicHandlers = new Set([
    'demo_users',
    'demo_login',
    'register',
    'login',
    'logout',
    'me',
    'update_profile',
    'list_addons',
    'orm_search',
    'orm_models',
    'workspaces_list',
    'settings_get',
    'nexus_list',
    'work_items_list',
    'notifications_list',
    'health',
    'meta',
  ]);

  let found = 0;
  for (const file of files) {
    const source = fs.readFileSync(path.join(CONTROLLERS, file), 'utf8');
    const re = /pub async fn ([a-z_]+)\(/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      if (!publicHandlers.has(match[1])) continue;
      found += 1;
      const start = match.index;
      const end = source.indexOf(') -> Result<Response> {', start);
      if (end === -1) continue;
      const body = source.slice(end, end + 500);
      assert.equal(
        /refuse_unauthenticated\(/.test(body),
        false,
        `${match[1]} reads, so it does not ask who the caller is`
      );
    }
  }

  assert.ok(found > 10, 'the routes that read are still there');
});

test('The data plane hands the token of the caller to the core server', () => {
  const proxy = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'routes', 'coreServerProxy.ts'),
    'utf8'
  );

  assert.match(
    proxy,
    /headers\.authorization = request\.headers\.authorization/,
    'the token of the caller is handed over with the request'
  );
});
