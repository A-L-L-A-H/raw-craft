import { parentPort, workerData } from 'node:worker_threads';

/**
 * The dispatch of a module, in a thread of its own.
 *
 * A module that loops for ever cannot be stopped in the thread that
 * called it — the call never returns, and the thread is stuck with it.
 * So the call is made in a thread of its own, and the thread is ended
 * when the call takes longer than it is given.
 *
 * The call was made in the thread of the server — so a module that loops
 * for ever held the whole server with it: every route of the workspace
 * stopped answering, and the only way out was to end the process. And a
 * module that was uploaded is not trusted — so anybody who could reach
 * the upload route could end the server with a few bytes.
 */

interface DispatchRequest {
  wasmBytes: Uint8Array;
  opcode: number;
  arg: number;
  timeoutMs: number;
  /**
   * The capabilities the module was given.
   *
   * A module that was uploaded is given nothing — so every call it
   * makes is refused here, and the caller is never asked about it. So
   * the call of an uploaded module never reaches the workspace, whatever
   * the module does.
   */
  capabilities: number;
}

interface DispatchAnswer {
  ok: boolean;
  resultCode?: number;
  reason?: string;
}

const request = workerData as DispatchRequest;

try {
  // The module is instantiated here, so the memory of it is the memory of
  // this thread — and the thread is ended with it.
  const { instantiateCraftWasmBytes, isWasmOpcodePermitted } = await import(
    '../../../../packages/kernel/src/wasmAbi.ts'
  );

  // The calls the module makes are refused here when the module was not
  // given the right to make them.
  //
  // The call is made in a thread of its own, and the caller cannot be
  // asked about it from this thread — so the decision is made here, from
  // the capabilities the module was given. And a module that was
  // uploaded is given nothing, so every call it makes is refused.
  const handle = await instantiateCraftWasmBytes(request.wasmBytes, (opcode, arg) => {
    if (!isWasmOpcodePermitted(opcode, request.capabilities)) {
      return -403;
    }
    return arg;
  });

  const resultCode = handle.dispatchIntent(request.opcode, request.arg);
  const answer: DispatchAnswer = { ok: true, resultCode };
  parentPort?.postMessage(answer);
} catch (err) {
  const answer: DispatchAnswer = {
    ok: false,
    reason: err instanceof Error ? err.message : String(err),
  };
  parentPort?.postMessage(answer);
}
