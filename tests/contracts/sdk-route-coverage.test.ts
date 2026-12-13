import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FASTIFY_API_ZOD_CONTRACTS } from '@craft/contracts';

const ROOT = process.cwd();

/**
 * The client is the surface every screen uses, so every contracted route has
 * to be reachable through it.
 *
 * The catalogue of routes the SDK covers grew by hand, and a route could be
 * contracted without the client ever learning about it. This gate compares
 * the two sets.
 */

/** The routes the client is allowed to leave out, with the reason. */
const KNOWN_EXCEPTIONS: Record<string, string> = {
  // A stream never ends, so it is reached with a streaming call rather than
  // with a plain request.
  'GET /api/events/stream': 'streamed',
  'GET /api/sync/stream': 'streamed',
  'GET /api/control-plane/agent/stream': 'streamed',
};

/**
 * Reduces a path to its shape.
 *
 * The client writes a parameter as a template and the contract writes it as
 * a named segment, so the two are compared by their structure: the static
 * segments and where a parameter sits. A segment that is entirely a template
 * is a parameter, wherever it appears.
 */
function shape(raw: string): string {
  const withoutQuery = raw.split('?')[0];
  return withoutQuery
    .split('/')
    .map((segment) => {
      if (!segment) return segment;
      if (segment.startsWith(':')) return ':p';
      if (segment.includes('${')) return ':p';
      if (segment === 'p') return ':p';
      return segment;
    })
    .join('/');
}

/** The paths the client builds, reduced to their shape. */
function sdkRequestShapes(): Set<string> {
  const sources = [
    path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts'),
    path.join(ROOT, 'packages', 'sdk', 'src', 'domains', 'megaWaveDomains.ts'),
  ];

  const shapes = new Set<string>();
  for (const file of sources) {
    const source = fs.readFileSync(file, 'utf8');

    // A plain request, with or without the control plane prefix.
    for (const match of source.matchAll(
      /request(?:ControlPlane)?(?:Json|Text)\w*[^(]*\(\s*[`'"]([^`'"]+)[`'"]/g
    )) {
      shapes.add(shape(match[1]));
    }

    // A streamed request, which the client reaches with its own call.
    for (const match of source.matchAll(/streamPostSse[^(]*\(\s*[`'"]([^`'"]+)[`'"]/g)) {
      shapes.add(shape(match[1]));
    }

    // A path that is assembled from a template ends with the template, so the
    // static part in front of it is the route.
    for (const match of source.matchAll(/[`'"]([^`'"]*\$\{[^`'"]+)[`'"]/g)) {
      const staticPart = match[1].split('${')[0];
      if (staticPart.length > 1) shapes.add(shape(staticPart));
    }
  }
  return shapes;
}

test('The client covers every contracted route', () => {
  const sdkShapes = sdkRequestShapes();

  // The control plane calls live under their own prefix.
  const covered = new Set<string>();
  for (const s of sdkShapes) {
    covered.add(s);
    if (!s.startsWith('/api/')) {
      covered.add(`/api/control-plane${s}`);
    }
  }

  const missing = Object.keys(FASTIFY_API_ZOD_CONTRACTS).filter((key) => {
    if (key in KNOWN_EXCEPTIONS) return false;
    const routePath = key.slice(key.indexOf(' ') + 1);
    return !covered.has(shape(routePath));
  });

  assert.deepEqual(
    missing,
    [],
    `every contracted route needs a client method; missing:\n${missing.join('\n')}`
  );
});

test('The exceptions are the streams and nothing else', () => {
  for (const key of Object.keys(KNOWN_EXCEPTIONS)) {
    assert.ok(
      FASTIFY_API_ZOD_CONTRACTS[key],
      `the exception "${key}" must name a contracted route`
    );
    assert.equal(
      KNOWN_EXCEPTIONS[key],
      'streamed',
      `the only exception is a stream that never ends`
    );
  }
});
