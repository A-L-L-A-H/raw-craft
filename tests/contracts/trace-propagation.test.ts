import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The trace is carried on to the other planes.
 *
 * The server made a trace for every request — and gave it to nobody.
 * The core server, the control plane, and the compute sidecar each
 * started a trace of their own for the work they were asked to do.
 *
 * So the two halves of one request could not be put together: the
 * latency of the whole was the sum of two numbers that knew nothing of
 * each other, and the trace of the work was broken in the middle.
 *
 * So the trace is carried on — and the gate watches the upstream see
 * it.
 */

interface Upstream {
  port: number;
  /** The traceparents the upstream was asked with. */
  seen: Array<string | undefined>;
  /** Stops the upstream — so the suite does not wait for it. */
  stop: () => void;
}

async function startUpstream(): Promise<Upstream> {
  const seen: Array<string | undefined> = [];
  const server = http.createServer((req, res) => {
    seen.push(req.headers.traceparent as string | undefined);
    if (req.url?.startsWith('/api/core/')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    seen,
    stop: () => {
      // The sockets are destroyed as well as the server — a socket that
      // is kept alive would hold the close open, and the suite would
      // wait for a connection that is never closed.
      server.closeAllConnections?.();
      server.close();
    },
  };
}

test('The trace is carried on to the core server', async () => {
  const upstream = await startUpstream();
  const previous = process.env.CRAFT_CORE_SERVER_URL;
  process.env.CRAFT_CORE_SERVER_URL = `http://127.0.0.1:${upstream.port}`;

  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/api/core/health',
      headers: { traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' },
    });

    assert.ok(
      response.statusCode > 0,
      `the request is answered: ${response.statusCode}`
    );

    // The upstream was asked with a trace — and the trace is the one
    // the request carried, so the two halves of the request are one.
    assert.ok(
      upstream.seen.length > 0,
      'the core server was asked'
    );
    const seen = upstream.seen[upstream.seen.length - 1];
    assert.ok(seen, 'and it was asked with a trace');
    assert.match(
      seen,
      /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/,
      `and the trace is one the format of the standard names: ${seen}`
    );
    assert.ok(
      seen.includes('4bf92f3577b34da6a3ce929d0e0e4736'),
      `and it is the trace the request carried: ${seen}`
    );
  } finally {
    await app.close();
    upstream.stop();
    if (previous === undefined) {
      delete process.env.CRAFT_CORE_SERVER_URL;
    } else {
      process.env.CRAFT_CORE_SERVER_URL = previous;
    }
  }
});

/**
 * The answer carries the trace too.
 *
 * So a client that follows the trace of the answer can find the trace
 * of the work — and the trace of the answer is not a trace of its own.
 */
test('The answer carries the trace', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/api/workspaces',
      headers: { traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' },
    });

    const traceparent = response.headers.traceparent as string | undefined;
    assert.ok(traceparent, 'the answer carries a trace');
    assert.match(
      traceparent,
      /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/,
      `and it is one the format of the standard names: ${traceparent}`
    );
    assert.ok(
      traceparent.includes('4bf92f3577b34da6a3ce929d0e0e4736'),
      `and it is the trace the request carried: ${traceparent}`
    );
  } finally {
    await app.close();
  }
});

/**
 * The answer carries a trace of its own when the request carries none.
 *
 * So every request is in a trace — and not only the ones that arrived
 * with one.
 */
test('The answer carries a trace of its own when the request carries none', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const first = await app.inject({ method: 'GET', url: '/api/workspaces' });
    const second = await app.inject({ method: 'GET', url: '/api/workspaces' });

    const a = first.headers.traceparent as string | undefined;
    const b = second.headers.traceparent as string | undefined;

    assert.ok(a, 'the first request is in a trace');
    assert.ok(b, 'and the second is in a trace of its own');
    assert.notEqual(a, b, 'and the two are not the same trace');
  } finally {
    await app.close();
  }
});
