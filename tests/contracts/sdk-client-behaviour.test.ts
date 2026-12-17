import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createCraftSdk } from '../../packages/sdk/src/index.ts';

/**
 * The client stops waiting, and it says why.
 *
 * The gate of the client read the source of the client and looked for
 * the name of a timeout. So it passed as long as the name was there —
 * and a client that waited for ever passed it too.
 *
 * So the client is asked here — against a server that never answers.
 */

interface Slow {
  port: number;
  stop: () => void;
}

/** A server that never answers. */
async function startSlowServer(): Promise<Slow> {
  const server = http.createServer(() => {
    // The request is received and nothing is answered. Ever.
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    stop: () => {
      server.closeAllConnections?.();
      server.close();
    },
  };
}

test('The client stops waiting for a server that never answers', async () => {
  const slow = await startSlowServer();

  try {
    const sdk = createCraftSdk({
      baseUrl: `http://127.0.0.1:${slow.port}`,
      timeoutMs: 300,
    });

    const started = Date.now();
    let thrown: unknown = null;
    try {
      await sdk.system.getHealth();
    } catch (err) {
      thrown = err;
    }
    const elapsed = Date.now() - started;

    assert.ok(thrown, 'the client gives up rather than waiting for ever');
    assert.ok(
      elapsed < 5_000,
      `and it gives up in time: ${elapsed}ms — not after waiting for ever`
    );

    // And the caller is told why — so a caller can tell a timeout from
    // a server that is not there.
    const error = thrown as { code?: string; status?: number; message?: string };
    assert.equal(error.code, 'REQUEST_TIMEOUT', 'the failure says what it is');
    assert.equal(error.status, 408, 'and carries the status of it');
    assert.match(
      error.message ?? '',
      /timed out/i,
      'and says in words that the wait ran out'
    );
  } finally {
    slow.stop();
  }
});

/**
 * The client stops waiting on every request, not only on one.
 *
 * A timeout that was written on one route and not on the others left
 * the rest of the client waiting for ever.
 */
test('The client stops waiting on every request', async () => {
  const slow = await startSlowServer();

  try {
    const sdk = createCraftSdk({
      baseUrl: `http://127.0.0.1:${slow.port}`,
      timeoutMs: 300,
    });

    const calls: Array<() => Promise<unknown>> = [
      () => sdk.system.getHealth(),
      () => sdk.system.getMeta(),
      () => sdk.system.getDeepHealth(),
      () => sdk.orm.search('craft.work_item', { workspaceId: 'ws-studio-zero' }),
      () => sdk.workspaces.list(),
    ];

    for (const call of calls) {
      const started = Date.now();
      let thrown: unknown = null;
      try {
        await call();
      } catch (err) {
        thrown = err;
      }
      const elapsed = Date.now() - started;

      assert.ok(thrown, 'the request gives up rather than waiting for ever');
      assert.ok(
        elapsed < 5_000,
        `and it gives up in time: ${elapsed}ms`
      );
    }
  } finally {
    slow.stop();
  }
});

/**
 * The client does not wait for ever when there is no server at all.
 *
 * The port is closed — so the connection is refused at once — and the
 * caller is told the server could not be reached.
 */
test('The client does not wait for ever when there is no server at all', async () => {
  // A port that nothing listens on.
  const probe = http.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as { port: number }).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));

  const sdk = createCraftSdk({
    baseUrl: `http://127.0.0.1:${port}`,
    timeoutMs: 30_000,
  });

  const started = Date.now();
  let thrown: unknown = null;
  try {
    await sdk.system.getHealth();
  } catch (err) {
    thrown = err;
  }
  const elapsed = Date.now() - started;

  assert.ok(thrown, 'the request fails');
  assert.ok(elapsed < 5_000, `and it fails at once: ${elapsed}ms`);

  const error = thrown as { code?: string; status?: number };
  assert.equal(error.code, 'NETWORK_ERROR', 'the failure says what it is');
  assert.equal(error.status, 0, 'and carries the status of it');
});
