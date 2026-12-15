import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyRequest } from 'fastify';

/**
 * The bytes of the body that arrived.
 *
 * The body is parsed before a route sees it, so the bytes that arrived
 * are gone by the time the route runs. A webhook is signed over those
 * bytes — so the signature was checked over a body that had been parsed
 * and written out again, and any whitespace in the body made the
 * signature different from the one the sender wrote.
 *
 * The bytes are kept here, on the request, as they arrived.
 */
const RAW_BODY = Symbol.for('craft.rawBody');

type WithRawBody = FastifyRequest & { [RAW_BODY]?: string };

/**
 * Keeps the bytes of the body that arrived.
 */
export function setRawBody(request: FastifyRequest, raw: string): void {
  (request as WithRawBody)[RAW_BODY] = raw;
}

/**
 * The bytes of the body that arrived.
 *
 * It is empty when the body was not read as text — so a caller has to
 * know whether it has the bytes before it trusts them.
 */
export function getRawBody(request: FastifyRequest): string {
  return (request as WithRawBody)[RAW_BODY] ?? '';
}

/**
 * Keeps the bytes of the body that arrived, whatever parser reads it.
 *
 * The hook runs before the parser of the body — so it sees the bytes as
 * they arrived. The bytes are put back as a fresh stream, so the parser
 * still reads a body of its own.
 *
 * The parser of the framework is used as it is: it was replaced here, and
 * a second parser of the same kind was refused by the framework — so the
 * router could not keep the bytes on its own.
 */
export function registerRawBodyCapture(fastify: FastifyInstance): void {
  fastify.addHook('preParsing', (request, _reply, payload, done) => {
    // Only a request that carries a body is watched.
    //
    // A stream that stays open — the stream of the events — never ends,
    // so waiting for its end would hold the request for ever.
    const length = request.headers['content-length'];
    const hasBody =
      typeof length === 'string' && length.trim() !== '' && length.trim() !== '0';
    if (!hasBody || !payload || typeof (payload as { pipe?: unknown }).pipe !== 'function') {
      // The body is not a stream, so there are no bytes to keep.
      done(null, payload);
      return;
    }

    const chunks: Buffer[] = [];
    const source = payload as unknown as Readable;

    source.on('data', (chunk: Buffer) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    });
    source.on('error', (err: Error) => {
      done(err instanceof Error ? err : new Error(String(err)));
    });
    source.on('end', () => {
      const raw = Buffer.concat(chunks);
      setRawBody(request, raw.toString('utf8'));
      // The bytes are given back as a stream of their own, so the parser
      // reads a body it did not read before.
      done(null, Readable.from(raw) as unknown as typeof payload);
    });
  });
}
