import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FASTIFY_API_ZOD_CONTRACTS } from '@craft/contracts';

const ROOT = process.cwd();
const SCHEMAS_PATH = path.join(ROOT, 'packages', 'contracts', 'src', 'apiSchemas.ts');

/**
 * The routes whose answer has no JSON shape to check.
 *
 * A stream answers with text frames and the documentation answers with a
 * document, so neither has a set of fields a schema could name.
 */
const SHAPELESS_ROUTES = new Set(['GET /api/events/stream', 'GET /api/docs']);

type ContractShape = {
  response?: unknown;
  isSseStream?: boolean;
  isTextFormat?: boolean;
};

/**
 * A response contract that accepts any object cannot notice a drift.
 *
 * Ten routes answered with a plain record, so the shape of their responses
 * was never checked. The schemas name the fields now, and this gate keeps
 * them from going loose again.
 */
test('No contracted response accepts any object', () => {
  const source = fs.readFileSync(SCHEMAS_PATH, 'utf8');

  // A record without a value type asserts nothing about its contents.
  const untypedRecords = [
    ...source.matchAll(/response:\s*AnyRecord\b/g),
    ...source.matchAll(/response:\s*z\.record\(/g),
  ];

  assert.deepEqual(
    untypedRecords.map((m) => m[0]),
    [],
    'a response contract has to name the fields it expects'
  );
});

test('Every contracted response names its fields', () => {
  const loose: string[] = [];

  for (const [key, contract] of Object.entries(FASTIFY_API_ZOD_CONTRACTS)) {
    if (SHAPELESS_ROUTES.has(key)) continue;

    const { response, isSseStream, isTextFormat } = contract as ContractShape;
    const shape = (response as { _def?: { shape?: unknown } } | undefined)?._def?.shape;

    // An object schema names its fields, and that is what a JSON route wants.
    if (shape && typeof shape === 'object') {
      if (Object.keys(shape as Record<string, unknown>).length === 0) loose.push(key);
      continue;
    }

    // Anything else is only allowed when the answer is text, and a text
    // answer is only allowed when the route streams — or when it is a
    // text that has a shape of its own, which the schema checks.
    if (!isSseStream && !isTextFormat) loose.push(key);
  }

  assert.deepEqual(
    loose,
    [],
    'every contracted response has to name the fields it expects'
  );
});

test('The routes that assert nothing are the ones that cannot', () => {
  for (const key of SHAPELESS_ROUTES) {
    assert.ok(
      FASTIFY_API_ZOD_CONTRACTS[key],
      `the exception "${key}" must name a contracted route`
    );
  }

  // A route that answers with plain text has to be a stream, because a
  // stream is the only answer that has no JSON shape.
  //
  // Or it has to be a text that has a shape of its own — the metrics of
  // the server, for instance, which are the format Prometheus reads, and
  // whose shape the schema of the answer checks.
  for (const [key, contract] of Object.entries(FASTIFY_API_ZOD_CONTRACTS)) {
    const { response, isSseStream, isTextFormat } = contract as ContractShape;
    const shape = (response as { _def?: { shape?: unknown } } | undefined)?._def?.shape;
    if (shape && typeof shape === 'object') continue;
    if (key === 'GET /api/docs') continue;
    if (isTextFormat) {
      assert.notEqual(
        isSseStream,
        true,
        `"${key}" answers with a text of its own shape, and not with a stream`
      );
      continue;
    }
    assert.equal(
      isSseStream,
      true,
      `"${key}" answers with text but is not a stream, so it has to name fields`
    );
  }
});
