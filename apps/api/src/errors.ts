import type { FastifyReply } from 'fastify';

/**
 * The typed errors of the data plane, and the answers they become.
 *
 * Every route of the data plane used to catch everything and answer with
 * one status — a 400 — whatever had actually happened. So a record that
 * was not there was answered with "the body you sent is wrong", and a
 * caller could not tell a mistake of its own from a record that does not
 * exist.
 *
 * The statuses say what happened, and they are the ones the rest of the
 * world already uses:
 *
 * - 404 — the record that was asked for is not there.
 * - 403 — the record is there, and it is not yours.
 * - 501 — this workspace does not have that capability at all.
 * - 500 — the server broke. And it says nothing about its own innards.
 *
 * So the errors are typed here, the routes throw them, and the catch
 * blocks turn them into the status that fits.
 */

/**
 * A record that is not there.
 *
 * It is thrown where a record is looked for by its key and the key names
 * nothing — a patch that was never staged, a pipeline that was never
 * launched, a run of a workflow that does not exist.
 */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/**
 * A capability that this workspace does not have.
 *
 * It is thrown where a surface of the workspace is mounted by an add-on
 * that is not installed — the Signal Tower, the Observatory, the plugin of
 * the sign-in.
 *
 * It is a 501 and not a 404: a 404 says the record is not there, and the
 * record is not the point — the whole capability is missing. And the code
 * stays, so a client can still tell which capability is missing.
 */
export class CapabilityNotMountedError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = 'CapabilityNotMountedError';
  }
}

/**
 * The words the modules of the workspace use when a record is not there.
 *
 * The modules of the workspace — the coding agent, the workflow engine —
 * throw plain errors, and they say "not found" when the record they
 * looked for is not there. So the answer follows the words they use.
 *
 * The words are anchored on purpose: a mistake of the body — "the old
 * snippet not found verbatim in the file" — is a mistake of the body,
 * and it has to stay a 400. So only the messages that name a record
 * that is not there count.
 */
const RECORD_NOT_FOUND_PATTERNS: readonly RegExp[] = [
  /^(?:staged )?patch\b.*\bnot found\b/i,
  /^patch batch\b.*\bnot found\b/i,
  /^pipeline\b.*\bnot found\b/i,
  /^workflow run\b.*\bnot found\b/i,
  /^workflow\b.*\bnot found\b/i,
  /^skill\b.*\bnot found\b/i,
  /^starter cartridge\b.*\bnot found\b/i,
  /^session\b.*\bnot found\b/i,
  /^proposal\b.*\bnot found\b/i,
  /^work item\b.*\bnot found\b/i,
];

/**
 * Whether an error says that a record is not there.
 *
 * The typed error answers it outright. The plain errors of the modules of
 * the workspace answer it by the words they use — and only those words,
 * so a mistake of the body is still a mistake of the body.
 */
export function isNotFoundError(err: unknown): boolean {
  if (err instanceof NotFoundError) return true;
  if (!(err instanceof Error)) return false;
  return RECORD_NOT_FOUND_PATTERNS.some((pattern) => pattern.test(err.message));
}

/**
 * Whether an error says that the capability is not mounted.
 */
export function isCapabilityNotMountedError(err: unknown): boolean {
  return err instanceof CapabilityNotMountedError;
}

/**
 * The status an error is answered with.
 *
 * The errors that are not typed are the mistakes of the caller — a body
 * that does not fit — and they are answered with a 400.
 */
export function statusForError(err: unknown): number {
  if (isNotFoundError(err)) return 404;
  if (isCapabilityNotMountedError(err)) return 501;
  return 400;
}

/**
 * The code an error is answered with.
 *
 * The code is what a client branches on — so a capability that is not
 * mounted keeps its own code, and a record that is not there says so in
 * a code of its own.
 */
export function codeForError(err: unknown): string | undefined {
  if (err instanceof CapabilityNotMountedError) return err.code;
  if (isNotFoundError(err)) return 'RECORD_NOT_FOUND';
  return undefined;
}

/**
 * The message of an error that may be sent to a caller.
 *
 * The message of an error of the caller is the mistake itself — "the
 * workflow code Z is not one of A through J" — and it is sent, because a
 * caller cannot fix a mistake it cannot see.
 *
 * The message of an error of the server is another matter: it may carry
 * the path of the machine — the name of a file, the name of a folder, the
 * address of the disk of the database. So a route that does the work of
 * the server says that the message of the error is not to be sent, and
 * the message is logged on the server instead.
 */
export function publicMessageForError(
  err: unknown,
  fallback: string,
  exposeMessage = true
): string {
  if (!exposeMessage) return fallback;
  if (err instanceof NotFoundError) return err.message;
  if (err instanceof CapabilityNotMountedError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

/**
 * The answer of a route that caught an error.
 *
 * The status comes from the error, and the message comes from the error
 * only when the error is one the caller may read. The rest is logged on
 * the server — and the answer carries the code, so a client can still
 * branch on it.
 */
export function replyWithError(
  reply: FastifyReply,
  err: unknown,
  fallbackMessage: string,
  options?: {
    /**
     * Whether the message of the error may be sent to the caller.
     *
     * It is false for the routes that do the work of the server — the
     * ones that read the disk of the machine — because the message of
     * their errors carries the path of the machine.
     */
    exposeMessage?: boolean;
    log?: (message: string, err: unknown) => void;
  }
): FastifyReply {
  const status = statusForError(err);
  const code = codeForError(err);
  const exposeMessage = options?.exposeMessage ?? true;
  const message = publicMessageForError(err, fallbackMessage, exposeMessage);

  // A message that is not the message of the error is the inside of the
  // server — so it is logged there, and never sent.
  if (!exposeMessage || !(err instanceof Error)) {
    options?.log?.(fallbackMessage, err);
  }

  return reply.code(status).send(code ? { error: message, code } : { error: message });
}
