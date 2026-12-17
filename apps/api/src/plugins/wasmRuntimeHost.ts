import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import {
  instantiateCraftWasmBytes,
  isWasmOpcodePermitted,
  WASM_CAPABILITY_EVENT_EMIT,
  WASM_CAPABILITY_IDENTITY,
  WASM_CAPABILITY_ORM_READ,
  WASM_CAPABILITY_ORM_WRITE,
  WASM_CAPABILITY_UI_RENDER,
  type CraftWasmDescriptor,
  type CraftWasmInstanceHandle,
} from '@craft/kernel';

/**
 * How long a module is given to answer.
 *
 * A module that loops for ever cannot be stopped in the thread that
 * called it — so the call is made in a thread of its own, and the thread
 * is ended when the call takes longer than this.
 *
 * The time is short — a module of the catalogue answers in a moment, and
 * a module that took longer than this is not doing anything the
 * workspace needs.
 */
const WASM_DISPATCH_TIMEOUT_MS = 2_000;

/**
 * The worker that makes the call of a module.
 *
 * It is written here and not in a file of its own — so it is the same
 * everywhere the host runs, and it needs no loader to be read. A worker
 * of a file of TypeScript was not read at all in the job that runs the
 * gates, so the call of a module was never made there and the gate that
 * watches it waited for an answer that could not come.
 */
const WASM_DISPATCH_WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');

const CAPABILITY_UI_RENDER = 1 << 0;
const CAPABILITY_ORM_READ = 1 << 1;
const CAPABILITY_ORM_WRITE = 1 << 2;
const CAPABILITY_EVENT_EMIT = 1 << 3;
const CAPABILITY_IDENTITY = 1 << 4;

function permitted(opcode, capabilities) {
  if (opcode >= 100 && opcode < 200) return (capabilities & CAPABILITY_UI_RENDER) !== 0;
  if (opcode >= 200 && opcode < 300) return (capabilities & CAPABILITY_ORM_READ) !== 0;
  if (opcode >= 300 && opcode < 400) return (capabilities & CAPABILITY_ORM_WRITE) !== 0;
  if (opcode >= 400 && opcode < 500) return (capabilities & CAPABILITY_EVENT_EMIT) !== 0;
  if (opcode >= 500 && opcode < 600) return (capabilities & CAPABILITY_IDENTITY) !== 0;
  return false;
}

(async () => {
  try {
    const bytes = new Uint8Array(workerData.wasmBytes);
    const { instance } = await WebAssembly.instantiate(bytes.buffer, {
      craft_host: {
        syscall: (opcode, arg) => {
          if (!permitted(opcode, workerData.capabilities)) return -403;
          return arg;
        },
      },
    });
    const exports = instance.exports;
    const resultCode = exports.craft_dispatch_intent(workerData.opcode, workerData.arg);
    parentPort.postMessage({ ok: true, resultCode });
  } catch (err) {
    parentPort.postMessage({
      ok: false,
      reason: err && err.message ? err.message : String(err),
    });
  }
})();
`;

export interface BackendWasmSyscallResult {
  code: number;
  lastSyscall?: {
    opcode: number;
    arg: number;
    authorized: boolean;
  };
}

export interface VerifiedWasmModuleRecord {
  pluginId: string;
  sha256: string;
  sizeBytes: number;
  abiVersion: number;
  capabilities: number;
  descriptor: CraftWasmDescriptor;
  wasmBytes: Uint8Array;
  /**
   * Whether the module came with the server.
   *
   * A module that was uploaded is not trusted — so its call is made in
   * a thread of its own, and the thread is ended when the call takes
   * longer than it is given.
   */
  trusted: boolean;
}

export function computeWasmSha256Hex(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

export function verifyWasmSha256(bytes: Uint8Array, expectedSha256: string): boolean {
  const normalizedExpected = expectedSha256.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedExpected)) {
    return false;
  }
  const actual = computeWasmSha256Hex(bytes);
  return crypto.timingSafeEqual(
    Buffer.from(actual, 'hex'),
    Buffer.from(normalizedExpected, 'hex')
  );
}

/**
 * Node.js Backend WASM Component Host.
 * Verifies SHA-256 digests and WebAssembly binary validity before instantiation,
 * and enforces capability checks on syscalls originating from WASM components.
 */
export class CraftWasmBackendHost {
  private modules = new Map<string, VerifiedWasmModuleRecord>();

  /**
   * The capabilities a module is given.
   *
   * The module used to name its own capabilities, so an uploader granted
   * itself the right to write the workspace and to publish on the bus.
   * The right is now given by the server: a module that is uploaded
   * starts with nothing, and only a module of the catalogue — which the
   * server ships itself — keeps the capabilities it declares.
   */
  private grantedCapabilities(handle: CraftWasmInstanceHandle, trusted: boolean): number {
    if (trusted) return handle.capabilities;
    return 0;
  }

  public async registerVerifiedModule(
    pluginId: string,
    wasmBytes: Uint8Array,
    expectedSha256: string,
    options?: { trusted?: boolean }
  ): Promise<VerifiedWasmModuleRecord> {
    if (!verifyWasmSha256(wasmBytes, expectedSha256)) {
      throw new Error(`SHA-256 integrity verification failed for WASM plugin "${pluginId}".`);
    }
    const moduleBytes = new Uint8Array(wasmBytes.byteLength);
    moduleBytes.set(wasmBytes);
    if (!WebAssembly.validate(moduleBytes)) {
      throw new Error(`WebAssembly binary validation failed for plugin "${pluginId}".`);
    }

    const handle = await instantiateCraftWasmBytes(moduleBytes);
    if (handle.descriptor.pluginId !== pluginId) {
      throw new Error(
        `WASM descriptor pluginId "${handle.descriptor.pluginId}" does not match "${pluginId}".`
      );
    }

    const record: VerifiedWasmModuleRecord = {
      pluginId,
      sha256: expectedSha256.toLowerCase(),
      sizeBytes: wasmBytes.byteLength,
      abiVersion: handle.abiVersion,
      capabilities: this.grantedCapabilities(handle, options?.trusted === true),
      descriptor: handle.descriptor,
      wasmBytes: new Uint8Array(wasmBytes),
      trusted: options?.trusted === true,
    };
    this.modules.set(pluginId, record);
    return record;
  }

  public unregisterModule(pluginId: string): boolean {
    return this.modules.delete(pluginId);
  }

  public getModule(pluginId: string): VerifiedWasmModuleRecord | undefined {
    return this.modules.get(pluginId);
  }

  public listModules(): VerifiedWasmModuleRecord[] {
    return Array.from(this.modules.values());
  }

  /**
   * Runs the intent of a module.
   *
   * The caller is asked about the intent, and the module is asked again
   * about every call it really makes — because a module may run a call
   * the intent did not name.
   *
   * The intent used to be the only thing that was asked about, so a
   * module that was asked for a read could write the workspace and
   * publish on the bus, and the caller that was not signed in never
   * heard of it.
   */
  public async invokeModuleIntent(
    pluginId: string,
    opcode: number,
    arg = 0,
    onAuthorizedSyscall?: (opcode: number, arg: number) => number,
    onSyscall?: (opcode: number, arg: number) => boolean
  ): Promise<{
    resultCode: number;
    syscall: { opcode: number; arg: number; authorized: boolean };
    handle: CraftWasmInstanceHandle;
  }> {
    const mod = this.modules.get(pluginId);
    if (!mod) {
      throw new Error(`WASM plugin "${pluginId}" is not loaded in backend host.`);
    }

    let lastSyscall = { opcode, arg, authorized: false };
    const handle = await instantiateCraftWasmBytes(mod.wasmBytes, (sysOp, sysArg) => {
      // The capability of the module is asked about first, and then the
      // caller is asked about the call the module really makes.
      const permitted = isWasmOpcodePermitted(sysOp, mod.capabilities);
      const authorized = permitted && (onSyscall ? onSyscall(sysOp, sysArg) : true);
      lastSyscall = { opcode: sysOp, arg: sysArg, authorized };
      if (!authorized) {
        return -403;
      }
      return onAuthorizedSyscall ? onAuthorizedSyscall(sysOp, sysArg) : 1;
    });

    // The call of a module that was uploaded is made in a thread of its
    // own.
    //
    // It was made in the thread of the server — so a module that loops
    // for ever held the whole server with it. And a module that was
    // uploaded is not trusted: it is bytes that came from outside.
    const resultCode = mod.trusted
      ? handle.dispatchIntent(opcode, arg)
      : await this.dispatchInThread(mod.wasmBytes, opcode, arg, mod.capabilities);
    return {
      resultCode,
      syscall: lastSyscall,
      handle,
    };
  }

  /**
   * Makes the call of a module in a thread of its own, and ends the
   * thread when the call takes longer than it is given.
   *
   * The call was made in the thread of the server — so a module that
   * loops for ever held the whole server with it: every route of the
   * workspace stopped answering, and the only way out was to end the
   * process. And a module that was uploaded is not trusted — so anybody
   * who could reach the upload route could end the server with a few
   * bytes.
   */
  private async dispatchInThread(
    wasmBytes: Uint8Array,
    opcode: number,
    arg: number,
    capabilities: number
  ): Promise<number> {
    const worker = new Worker(WASM_DISPATCH_WORKER_SOURCE, {
      eval: true,
      workerData: {
        wasmBytes,
        opcode,
        arg,
        timeoutMs: WASM_DISPATCH_TIMEOUT_MS,
        capabilities,
      },
    });

    try {
      return await new Promise<number>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(
            new Error(
              `The module did not answer within ${WASM_DISPATCH_TIMEOUT_MS}ms, so it was ended.`
            )
          );
        }, WASM_DISPATCH_TIMEOUT_MS);

        // The thread is told when it cannot be started at all — so a
        // refusal says why, instead of waiting for the deadline.
        worker.on('error', (err: Error) => {
          clearTimeout(timer);
          reject(
            new Error(`The thread of the module could not be started: ${err.message}`)
          );
        });
        worker.on('exit', (code) => {
          clearTimeout(timer);
          reject(
            new Error(`The thread of the module ended before it answered (${code}).`)
          );
        });

        worker.on('message', (answer: { ok: boolean; resultCode?: number; reason?: string }) => {
          clearTimeout(timer);
          if (answer.ok) resolve(answer.resultCode ?? 0);
          else reject(new Error(answer.reason ?? 'The module could not be called.'));
        });
      });
    } finally {
      // The thread is ended whether the call answered or not — so a
      // module that loops for ever leaves nothing running.
      //
      // The ending is given a moment of its own — so a thread that is
      // inside a module that loops for ever, which cannot be ended
      // politely, does not hold the caller with it.
      await Promise.race([
        worker.terminate(),
        new Promise((resolve) => setTimeout(resolve, 500)),
      ]);
    }
  }
}

