import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API_SRC = path.join(ROOT, 'apps', 'api', 'src');

/**
 * A route that acts has to ask who the caller is.
 *
 * The marketplace plugin passed the gate every route that acts passes. The
 * signal tower plugin did not, so its three routes — one of which calls the
 * model — were open to anyone who could reach the server.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.ts$/.test(entry.name) && !entry.name.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

test('Every route that acts passes the gate', () => {
  const files = walk(API_SRC);
  const offenders: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const lines = source.split('\n');

    const re = /fastify\.(post|put|patch|delete)\(\s*'([^']+)'/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      const route = match[2];
      const startLine = source.slice(0, match.index).split('\n').length;
      // The body of the route is what follows it, up to the end of the
      // route itself.
      //
      // It used to be a fixed number of lines — so a route whose guard
      // was a few lines further down was reported as having no guard at
      // all, and a route whose neighbour had a guard was reported as
      // having one.
      //
      // And the end was found by the first "});" — but a refusal of the
      // route ends with one too, so the body was cut at the refusal and
      // the guard that came after it was never seen. So the end is found
      // by the indentation: the route ends where a line begins at the
      // indentation the route was written at.
      const routeIndent = (lines[startLine - 1].match(/^\s*/) ?? [''])[0].length;
      let end = lines.length;
      for (let cursor = startLine; cursor < lines.length; cursor += 1) {
        const text = lines[cursor];
        if (cursor === startLine - 1) continue;
        if (/^\s*fastify\.(get|post|put|patch|delete)\(\s*'/.test(text)) {
          end = cursor;
          break;
        }
        const indent = (text.match(/^\s*/) ?? [''])[0].length;
        if (indent <= routeIndent && /^\s*\}/.test(text)) {
          end = cursor + 1;
          break;
        }
      }
      const body = lines.slice(startLine - 1, end).join('\n');

      // The routes that are public by design.
      if (
        route.startsWith('/api/auth/') ||
        route.includes('/oauth/') ||
        route.startsWith('/api/control-plane/oauth/')
      ) {
        continue;
      }

      // Telemetry is not a change to the workspace. It is read back by the
      // observer and written by the browser, and it is bounded instead.
      if (route === '/api/observability/ingest') {
        continue;
      }

      // The webhook that comes in is signed by the sender, not by a
      // session — so it asks the sender who it is, and it refuses the
      // webhook whose signature is not good.
      //
      // The Go control plane answers it the same way.
      if (route.includes('/webhooks/inbound/')) {
        continue;
      }

      const gated =
        /enforceMutationAuth\(/.test(body) ||
        /enforceWorldRbac\(/.test(body) ||
        /resolveCaller\(/.test(body);

      if (!gated) {
        offenders.push(
          `${path.relative(ROOT, file)}:${startLine} ${match[1].toUpperCase()} ${route}`
        );
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `every route that acts has to ask who the caller is: ${offenders.join(', ')}`
  );
});

test('The gate is handed to every plugin', () => {
  const host = fs.readFileSync(path.join(API_SRC, 'plugins', 'pluginHost.ts'), 'utf8');

  // The context every plugin is given carries the gate.
  assert.match(
    host,
    /enforceMutationAuth: MutationAuthEnforcer;/,
    'the context of a plugin carries the gate'
  );
  assert.match(
    host,
    /enforceMutationAuth: this\.rbac\.enforceMutationAuth/,
    'the gate is handed to the plugin'
  );
});

test('The routes of the signal tower pass the gate', () => {
  const plugin = fs.readFileSync(
    path.join(API_SRC, 'plugins', 'signalTowerPlugin.ts'),
    'utf8'
  );

  // The three routes that act.
  for (const route of [
    '/api/ai/stream',
    '/api/ai/agent-plan',
    '/api/ai/proposals/:id/reject',
  ]) {
    const start = plugin.indexOf(`fastify.post('${route}'`);
    assert.ok(start > 0, `the plugin serves ${route}`);

    const body = plugin.slice(start, start + 600);
    assert.match(
      body,
      /enforceMutationAuth\(request, reply\)/,
      `${route} asks who the caller is`
    );
  }
});

test('A request may not carry an endless number of spans', () => {
  const routes = fs.readFileSync(
    path.join(API_SRC, 'observability', 'observabilityRoutes.ts'),
    'utf8'
  );

  assert.match(
    routes,
    /MAX_SPANS_PER_REQUEST/,
    'the number of spans one request may carry is bounded'
  );
  assert.match(
    routes,
    /TOO_MANY_SPANS/,
    'a request that carries too many is refused'
  );
});
