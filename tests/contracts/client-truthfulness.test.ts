import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftApiError, CraftTransport } from '../../packages/sdk/src/transport.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CLIENT = path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts');

/**
 * A failure of the request is a failure the caller can read.
 *
 * The network that is not there and the wait that ran out were the raw
 * error of the language, so a caller that catches the error of the client
 * — which carries the status and the code — missed the most common
 * failure of all.
 */
test('A network failure is an error the caller can read', async () => {
  const transport = new CraftTransport({
    baseUrl: 'http://localhost:1',
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
  });

  const error = await transport.requestJson('/api/thing').catch((err: unknown) => err);
  assert.ok(error instanceof CraftApiError, 'the failure is the error of the client');
  assert.equal((error as CraftApiError).status, 0, 'the network that is not there');
  assert.equal((error as CraftApiError).code, 'NETWORK_ERROR');
});

test('A wait that ran out is an error the caller can read', async () => {
  const transport = new CraftTransport({
    baseUrl: 'http://localhost:1',
    timeoutMs: 50,
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(
            Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })
          );
        });
      }),
  });

  const error = await transport.requestJson('/api/thing').catch((err: unknown) => err);
  assert.ok(error instanceof CraftApiError, 'the failure is the error of the client');
  assert.equal((error as CraftApiError).status, 408, 'the wait that ran out');
  assert.equal((error as CraftApiError).code, 'REQUEST_TIMEOUT');
});

/**
 * An answer with nothing in it is not a failure.
 *
 * It used to be a parse error of the language, so a caller that catches
 * the error of the client — which carries the status and the code — was
 * not told what happened.
 */
test('An answer with nothing in it is not a failure', async () => {
  const transport = new CraftTransport({
    baseUrl: 'http://localhost:1',
    fetchImpl: async () => new Response(null, { status: 204 }),
  });

  const answer = await transport.requestJson('/api/thing');
  assert.equal(answer, undefined, 'the answer is nothing, and it is not an error');
});

test('An answer that is not JSON is an error the caller can read', async () => {
  const transport = new CraftTransport({
    baseUrl: 'http://localhost:1',
    fetchImpl: async () => new Response('<html>not json</html>', { status: 200 }),
  });

  const error = await transport.requestJson('/api/thing').catch((err: unknown) => err);
  assert.ok(error instanceof CraftApiError, 'the failure is the error of the client');
  assert.equal((error as CraftApiError).code, 'INVALID_JSON_RESPONSE');
});

/**
 * A change of the workspace names the workspace.
 *
 * The client made it optional, so every change was refused — and the
 * refusal was one the caller could not act on.
 */
test('A change of the workspace names the workspace', () => {
  const source = fs.readFileSync(CLIENT, 'utf8');

  // The update of a work item.
  assert.match(
    source,
    /\}> & \{ workspaceId: string \}/,
    'the update of a work item names the workspace'
  );
  // And the reading of a notification.
  assert.match(
    source,
    /markRead: \(id: string, workspaceId: string\)/,
    'the reading of a notification names the workspace'
  );
});
