import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import {
  isWasmMemoryWithinBounds,
  isWasmOpcodePermitted,
  readDeclaredWasmMaximumPages,
  readDeclaredWasmMemoryPages,
  WASM_CAPABILITY_EVENT_EMIT,
  WASM_CAPABILITY_IDENTITY,
  WASM_CAPABILITY_ORM_READ,
  WASM_CAPABILITY_ORM_WRITE,
  WASM_CAPABILITY_UI_RENDER,
  WASM_MAX_MEMORY_GROW_PAGES,
  WASM_MAX_MEMORY_PAGES,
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
 * How long the making of a module is given.
 *
 * The making of a module is the making of it, the reading of its
 * descriptor and the asking of it about its version — and a module may
 * loop for ever in any of those. So the making is given a deadline of
 * its own, and a module that does not answer within it is refused.
 */
const WASM_REGISTRATION_TIMEOUT_MS = 2_000;

/**
 * The worker that makes the call of a module.
 *
 * It is written here and not in a file of its own — so it is the same
 * everywhere the host runs, and it needs no loader to be read. A worker
 * of a file of TypeScript was not read at all in the job that runs the
 * gates, so the call of a module was never made there and the gate that
 * watches it waited for an answer that could not come.
 *
 * The worker holds three things:
 *
 *  - It makes the module. Nothing of a module is ever made in the thread
 *    of the server — a module that loops for ever in the making held the
 *    whole server with it, and no route of the workspace answered any
 *    more.
 *  - It asks the host about a call the module makes. The answer travels
 *    through a buffer the two of them share, because a thread that is
 *    inside a call cannot read its own messages.
 *  - It watches the memory of the module, so a module cannot grow its
 *    memory past the ceiling the server set.
 */
const WASM_DISPATCH_WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');

const CAPABILITY_UI_RENDER = 1 << 0;
const CAPABILITY_ORM_READ = 1 << 1;
const CAPABILITY_ORM_WRITE = 1 << 2;
const CAPABILITY_EVENT_EMIT = 1 << 3;
const CAPABILITY_IDENTITY = 1 << 4;

const MEMORY_PAGE_BYTES = 64 * 1024;
const MAX_MEMORY_PAGES = workerData.maxMemoryPages;
const MAX_GROW_PAGES = workerData.maxMemoryGrowPages;

/**
 * The cells of the buffer that the two of them share.
 *
 * 0 - the sequence of the call that is waiting for an answer
 * 1 - the sequence of the answer
 * 2 - the call that is waiting
 * 3 - the argument of the call
 * 4 - the answer of the host
 */
const CELLS = 8;

function permitted(opcode, capabilities) {
  if (opcode >= 100 && opcode < 200) return (capabilities & CAPABILITY_UI_RENDER) !== 0;
  if (opcode >= 200 && opcode < 300) return (capabilities & CAPABILITY_ORM_READ) !== 0;
  if (opcode >= 300 && opcode < 400) return (capabilities & CAPABILITY_ORM_WRITE) !== 0;
  if (opcode >= 400 && opcode < 500) return (capabilities & CAPABILITY_EVENT_EMIT) !== 0;
  if (opcode >= 500 && opcode < 600) return (capabilities & CAPABILITY_IDENTITY) !== 0;
  return false;
}

/**
 * Reads an unsigned number of the LEB128 encoding.
 */
function readUnsignedLeb128(bytes, start) {
  let result = 0;
  let shift = 0;
  let index = start;
  while (index < bytes.length) {
    const byte = bytes[index];
    result += (byte & 0x7f) * Math.pow(2, shift);
    index += 1;
    if ((byte & 0x80) === 0) return { value: result, bytes: index - start };
    shift += 7;
    if (shift > 35) return null;
  }
  return null;
}

/**
 * Writes an unsigned number of the LEB128 encoding.
 */
function writeUnsignedLeb128(value) {
  const out = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return out;
}

/**
 * Holds the memory of a module inside the ceiling.
 *
 * The ceiling is put into the binary of the module — so the module
 * itself cannot grow its memory past it, and the engine refuses the
 * growth instead of giving the memory. So the memory is never asked for
 * in the first place.
 */
function capMemoryLimits(bytes, maxPages) {
  if (bytes.length < 8) return bytes;

  const sections = [];
  let offset = 8;
  while (offset < bytes.length) {
    const sectionId = bytes[offset];
    offset += 1;
    const size = readUnsignedLeb128(bytes, offset);
    if (size === null) return bytes;
    offset += size.bytes;
    const sectionStart = offset;
    const sectionEnd = sectionStart + size.value;
    if (sectionEnd > bytes.length) return bytes;
    sections.push([sectionId].concat(Array.prototype.slice.call(bytes, sectionStart, sectionEnd)));
    offset = sectionEnd;
  }

  const out = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  for (const section of sections) {
    const sectionId = section[0];
    const payload = section.slice(1);

    if (sectionId !== 5) {
      out.push(sectionId, ...writeUnsignedLeb128(payload.length), ...payload);
      continue;
    }

    const capped = [];
    let index = 0;
    const count = readUnsignedLeb128(payload, index);
    if (count === null) {
      out.push(sectionId, ...writeUnsignedLeb128(payload.length), ...payload);
      continue;
    }
    capped.push(...writeUnsignedLeb128(count.value));
    index += count.bytes;

    for (let memory = 0; memory < count.value; memory += 1) {
      const flags = readUnsignedLeb128(payload, index);
      if (flags === null) return bytes;
      index += flags.bytes;
      const minimum = readUnsignedLeb128(payload, index);
      if (minimum === null) return bytes;
      index += minimum.bytes;

      const hasMaximum = flags.value === 0x01;
      let maximum = maxPages;
      if (hasMaximum) {
        const read = readUnsignedLeb128(payload, index);
        if (read === null) return bytes;
        index += read.bytes;
        maximum = read.value;
      }

      const held = Math.min(maximum, maxPages);
      capped.push(0x01, ...writeUnsignedLeb128(minimum.value), ...writeUnsignedLeb128(held));
    }

    out.push(sectionId, ...writeUnsignedLeb128(capped.length), ...capped);
  }

  return Uint8Array.from(out);
}

/**
 * The memory of a module, watched.
 *
 * A module may ask for more memory while it runs — so the memory it
 * holds is checked after every call it makes, and a module that grew
 * past the ceiling is refused rather than left to take the memory of the
 * machine.
 */
function memoryWithinBounds(memory) {
  if (!memory || typeof memory.buffer !== 'object') return true;
  const pages = memory.buffer.byteLength / MEMORY_PAGE_BYTES;
  if (pages > MAX_MEMORY_PAGES) {
    throw new Error(
      'The module grew its memory to ' + pages + ' pages, and the most a module may hold is ' +
      MAX_MEMORY_PAGES + ' pages.'
    );
  }
  return true;
}

/**
 * Asks the host about a call the module makes.
 *
 * The answer travels through the buffer the two of them share — because
 * the thread is inside the call of the module and cannot read its own
 * messages while it waits.
 */
function askTheHost(state, opcode, arg) {
  const seq = Atomics.add(state, 0, 2) + 2;
  Atomics.store(state, 1, seq);
  Atomics.store(state, 2, opcode);
  Atomics.store(state, 3, arg);
  Atomics.store(state, 4, -1);
  Atomics.notify(state, 1);
  parentPort.postMessage({ type: 'syscall', seq: seq, opcode: opcode, arg: arg });

  const outcome = Atomics.wait(state, 1, seq, workerData.timeoutMs);
  if (outcome === 'timed-out') return -403;
  return Atomics.load(state, 4);
}

/**
 * Makes the module and asks it about its version.
 *
 * The descriptor of the module is read out of its memory, and the version
 * of it is asked of it — both of them inside this thread, never in the
 * thread of the server.
 */
async function describeTheModule(bytes, capabilities, state) {
  // The memory the module may grow to is held inside the ceiling — so
  // the module itself cannot ask for more than it may have, and the
  // engine refuses the growth instead of giving the memory.
  const capped = capMemoryLimits(bytes, MAX_GROW_PAGES);
  const { instance } = await WebAssembly.instantiate(capped.buffer, {
    craft_host: {
      syscall: (opcode, arg) => {
        if (!permitted(opcode, capabilities)) return -403;
        return askTheHost(state, opcode, arg);
      },
    },
  });

  const exports = instance.exports;
  if (
    !exports.memory ||
    !exports.craft_abi_version ||
    !exports.craft_ui_ptr ||
    !exports.craft_ui_len ||
    !exports.craft_dispatch_intent
  ) {
    throw new Error('WASM binary does not satisfy CRAFT Component ABI v1 exports.');
  }

  const abiVersion = exports.craft_abi_version();
  if (abiVersion !== 1) {
    throw new Error('Unsupported CRAFT WASM ABI version: ' + abiVersion);
  }

  const ptr = exports.craft_ui_ptr();
  const len = exports.craft_ui_len();
  const memView = new Uint8Array(exports.memory.buffer, ptr, len);
  const descriptor = JSON.parse(new TextDecoder().decode(memView));

  return {
    abiVersion: abiVersion,
    capabilities: exports.craft_capabilities ? exports.craft_capabilities() : descriptor.capabilities,
    descriptor: descriptor,
    instance: instance,
  };
}

/**
 * The thread of the making of a module.
 *
 * It takes the modules one after the other and answers about each of
 * them — so the making of a hundred modules of the catalogue costs one
 * thread, not a hundred of them. And a module that loops for ever holds
 * this thread with it, and not the thread of the server.
 */
if (workerData.mode === 'inspect') {
  const state = new Int32Array(workerData.state);
  parentPort.on('message', async (message) => {
    if (!message || message.type !== 'inspect') return;
    const id = message.id;
    try {
      const bytes = new Uint8Array(message.wasmBytes);
      const described = await describeTheModule(bytes, 0, state);
      parentPort.postMessage({
        type: 'inspected',
        id: id,
        ok: true,
        abiVersion: described.abiVersion,
        capabilities: described.capabilities,
        descriptor: described.descriptor,
      });
    } catch (err) {
      parentPort.postMessage({
        type: 'inspected',
        id: id,
        ok: false,
        reason: err && err.message ? err.message : String(err),
      });
    }
  });
} else {
  (async () => {
    try {
      const bytes = new Uint8Array(workerData.wasmBytes);
      const state = new Int32Array(workerData.state);
      const described = await describeTheModule(bytes, workerData.capabilities, state);

      // The call of the module.
      const exports = described.instance.exports;
      const resultCode = exports.craft_dispatch_intent(workerData.opcode, workerData.arg);
      memoryWithinBounds(exports.memory);
      parentPort.postMessage({
        ok: true,
        mode: 'dispatch',
        resultCode: resultCode,
        abiVersion: described.abiVersion,
        capabilities: described.capabilities,
        descriptor: described.descriptor,
      });
    } catch (err) {
      parentPort.postMessage({
        ok: false,
        reason: err && err.message ? err.message : String(err),
      });
    }
  })();
}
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
  /**
   * The capabilities the module says it has.
   *
   * They are not the right of the module — the right is given by the
   * server, and it is `capabilities` above. This is only what the module
   * claims, so it can be shown as a claim and not as a right.
   */
  declaredCapabilities: number;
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
  /**
   * The pages of memory the module declares.
   *
   * The memory is read out of the binary of the module, without running
   * it — so a module that asks for a memory of gigabytes is refused
   * before the machine is asked for it.
   */
  declaredMemoryPages: number | null;
  /**
   * The most pages of memory the module may grow to, as it declares it.
   */
  declaredMemoryMaxPages: number | null;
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
 * The port of a thread.
 *
 * The thread itself can be told not to hold the life of the server with
 * it — but the port that carries the messages of it holds it with it
 * too, and the port is not part of the public shape of a thread. So it
 * is looked for among the parts of the thread that are named, and it is
 * told not to hold the life of the server either.
 */
function unrefWorkerPorts(worker: Worker): void {
  const candidate = worker as unknown as Record<symbol, unknown>;
  for (const symbol of Object.getOwnPropertySymbols(candidate)) {
    const value = candidate[symbol];
    if (!value || typeof value !== 'object') continue;
    if (!('unref' in value) || !('ref' in value)) continue;
    const port = value as { unref?: () => void };
    if (typeof port.unref !== 'function') continue;
    try {
      port.unref();
    } catch {
      // The port does not hold the life of the server with it — so a
      // refusal to let it go is not a failure of the server.
    }
  }
}

/**
 * The answer of the worker.
 *
 * The worker is the only place a module is made and the only place a
 * module is called — so its answer carries everything the server needs
 * to know about the module.
 */
interface WasmWorkerAnswer {
  ok: boolean;
  mode?: 'register' | 'dispatch';
  resultCode?: number;
  abiVersion?: number;
  capabilities?: number;
  descriptor?: CraftWasmDescriptor;
  reason?: string;
}

/**
 * Node.js Backend WASM Component Host.
 * Verifies SHA-256 digests and WebAssembly binary validity before instantiation,
 * and enforces capability checks on syscalls originating from WASM components.
 */
export class CraftWasmBackendHost {
  private modules = new Map<string, VerifiedWasmModuleRecord>();

  /**
   * The thread that makes the modules.
   *
   * It is made once and it is asked about the modules one after the
   * other — so the making of a hundred modules of the catalogue costs
   * one thread and not a hundred of them.
   *
   * It is ended when the thread of it cannot answer any more — so a
   * module that held it with it does not hold the rest of the life of
   * the server with it.
   */
  private inspector: {
    worker: Worker;
    pending: Map<number, (answer: WasmWorkerAnswer) => void>;
    nextId: number;
    broken: boolean;
  } | null = null;

  /**
   * The capabilities a module is given.
   *
   * The module used to name its own capabilities, so an uploader granted
   * itself the right to write the workspace and to publish on the bus.
   * The right is now given by the server: a module that is uploaded
   * starts with nothing, and only a module of the catalogue — which the
   * server ships itself — keeps the capabilities it declares.
   */
  private grantedCapabilities(declaredCapabilities: number, trusted: boolean): number {
    if (trusted) return declaredCapabilities;
    return 0;
  }

  /**
   * Ends the thread that makes the modules.
   *
   * The host is ended with the server, so a thread of it is left
   * running with it.
   */
  public async close(): Promise<void> {
    const inspector = this.inspector;
    this.inspector = null;
    if (!inspector) return;
    for (const resolve of inspector.pending.values()) {
      resolve({ ok: false, reason: 'The host of the modules was ended.' });
    }
    inspector.pending.clear();
    await Promise.race([
      inspector.worker.terminate(),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]);
  }

  /**
   * Asks the thread that makes the modules about one module.
   *
   * The thread is made when it is needed — so a server that has no
   * module pays nothing for it.
   */
  private inspectInThread(wasmBytes: Uint8Array): Promise<WasmWorkerAnswer> {
    const inspector = this.ensureInspector();
    const id = inspector.nextId;
    inspector.nextId += 1;

    return new Promise<WasmWorkerAnswer>((resolve) => {
      // The deadline of the wall clock of the server — the last net. A
      // module that holds the thread of the making with it cannot hold
      // the request for ever.
      const timer = setTimeout(() => {
        inspector.pending.delete(id);
        // The thread is ended — so a module that held it with it does
        // not hold the next making with it.
        this.discardInspector();
        resolve({
          ok: false,
          reason: `The module did not answer within ${WASM_REGISTRATION_TIMEOUT_MS}ms, so it was refused.`,
        });
      }, WASM_REGISTRATION_TIMEOUT_MS);

      inspector.pending.set(id, (answer) => {
        clearTimeout(timer);
        resolve(answer);
      });

      inspector.worker.postMessage({ type: 'inspect', id, wasmBytes });
    });
  }

  /**
   * The thread that makes the modules, made when it is needed.
   */
  private ensureInspector(): NonNullable<CraftWasmBackendHost['inspector']> {
    if (this.inspector && !this.inspector.broken) return this.inspector;

    const state = new SharedArrayBuffer(32);
    const worker = new Worker(WASM_DISPATCH_WORKER_SOURCE, {
      eval: true,
      workerData: {
        wasmBytes: new Uint8Array(0),
        opcode: 0,
        arg: 0,
        timeoutMs: WASM_REGISTRATION_TIMEOUT_MS,
        capabilities: 0,
        state,
        mode: 'inspect',
        maxMemoryPages: WASM_MAX_MEMORY_PAGES,
        maxMemoryGrowPages: WASM_MAX_MEMORY_GROW_PAGES,
      },
    });

    const inspector = {
      worker,
      pending: new Map<number, (answer: WasmWorkerAnswer) => void>(),
      nextId: 1,
      broken: false,
    };

    worker.on('message', (message: WasmWorkerAnswer & { type?: string; id?: number }) => {
      if (message.type !== 'inspected') return;
      const id = message.id ?? 0;
      const resolve = inspector.pending.get(id);
      if (!resolve) return;
      inspector.pending.delete(id);
      resolve(message);
    });

    worker.on('error', () => {
      inspector.broken = true;
      for (const resolve of inspector.pending.values()) {
        resolve({ ok: false, reason: 'The thread that makes the modules could not be started.' });
      }
      inspector.pending.clear();
    });

    worker.on('exit', () => {
      inspector.broken = true;
      for (const resolve of inspector.pending.values()) {
        resolve({ ok: false, reason: 'The thread that makes the modules ended before it answered.' });
      }
      inspector.pending.clear();
    });

    // The thread does not hold the life of the server with it — so a
    // server that is ended does not wait for a thread that is idle.
    // The deadline of a making is a timer of the server, so the thread
    // is still there when it is asked.
    //
    // It is told after the ear of it is attached — because the ear of it
    // is what holds the life of the server with it as well, and a thread
    // whose ear is attached after the telling holds it again.
    worker.unref();
    unrefWorkerPorts(worker);

    this.inspector = inspector;
    return inspector;
  }

  /**
   * Ends the thread that makes the modules — so it is made again when a
   * module is made after that.
   */
  private discardInspector(): void {
    const inspector = this.inspector;
    this.inspector = null;
    if (!inspector) return;
    void Promise.race([
      inspector.worker.terminate(),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]);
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

    // The memory the module asks for is read out of its binary, before
    // anything of it is made — so a module that asks for a memory of
    // gigabytes is refused before the machine is asked for it.
    const bounds = isWasmMemoryWithinBounds(moduleBytes);
    if (!bounds.ok) {
      throw new Error(
        `The module "${pluginId}" was refused: ${bounds.reason ?? 'it asks for more memory than it may hold.'}`
      );
    }
    const declaredMemoryPages = readDeclaredWasmMemoryPages(moduleBytes);
    const declaredMemoryMaxPages = readDeclaredWasmMaximumPages(moduleBytes);

    // The module is made in a thread of its own.
    //
    // It was made in the thread of the server — so a module that loops
    // for ever in the making held the whole server with it: every route
    // of the workspace stopped answering, and the only way out was to
    // end the process. And a module that was uploaded is not trusted: it
    // is bytes that came from outside.
    const answer = await this.inspectInThread(moduleBytes);

    if (!answer.ok) {
      throw new Error(
        `The module "${pluginId}" was refused: ${answer.reason ?? 'it could not be made.'}`
      );
    }

    const descriptor = answer.descriptor;
    if (!descriptor || descriptor.pluginId !== pluginId) {
      throw new Error(
        `WASM descriptor pluginId "${descriptor?.pluginId ?? 'none'}" does not match "${pluginId}".`
      );
    }

    const declaredCapabilities = answer.capabilities ?? descriptor.capabilities ?? 0;
    const record: VerifiedWasmModuleRecord = {
      pluginId,
      sha256: expectedSha256.toLowerCase(),
      sizeBytes: wasmBytes.byteLength,
      abiVersion: answer.abiVersion ?? 1,
      capabilities: this.grantedCapabilities(declaredCapabilities, options?.trusted === true),
      declaredCapabilities,
      descriptor,
      wasmBytes: new Uint8Array(wasmBytes),
      trusted: options?.trusted === true,
      declaredMemoryPages,
      declaredMemoryMaxPages,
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
   *
   * The module is made and called in a thread of its own — never in the
   * thread of the server. It used to be made in the thread of the server
   * as well, only to wire the answer of the host to it — so the module
   * was made twice, and the second making was the one that held the
   * whole server with it.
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

    const answer = await this.runInWorker({
      mode: 'dispatch',
      wasmBytes: mod.wasmBytes,
      opcode,
      arg,
      capabilities: mod.capabilities,
      timeoutMs: WASM_DISPATCH_TIMEOUT_MS,
      refused: `The module did not answer within ${WASM_DISPATCH_TIMEOUT_MS}ms, so it was ended.`,
      onSyscall: (sysOp: number, sysArg: number): number => {
        // The capability of the module is asked about first, and then the
        // caller is asked about the call the module really makes.
        const permitted = isWasmOpcodePermitted(sysOp, mod.capabilities);
        const authorized = permitted && (onSyscall ? onSyscall(sysOp, sysArg) : true);
        lastSyscall = { opcode: sysOp, arg: sysArg, authorized };
        if (!authorized) {
          return -403;
        }
        return onAuthorizedSyscall ? onAuthorizedSyscall(sysOp, sysArg) : 1;
      },
    });

    if (!answer.ok) {
      throw new Error(answer.reason ?? 'The module could not be called.');
    }

    const descriptor = answer.descriptor ?? mod.descriptor;
    const handle: CraftWasmInstanceHandle = {
      abiVersion: answer.abiVersion ?? mod.abiVersion,
      // The right of the module is the one the server gave it — not the
      // one the module claims for itself.
      capabilities: mod.capabilities,
      descriptor,
      dispatchIntent: () => answer.resultCode ?? 0,
      wasmSizeBytes: mod.wasmBytes.byteLength,
    };

    return {
      resultCode: answer.resultCode ?? 0,
      syscall: lastSyscall,
      handle,
    };
  }

  /**
   * Makes a module and calls it in a thread of its own, and ends the
   * thread when it takes longer than it is given.
   *
   * The module is made in the thread of the server — so a module that
   * loops for ever held the whole server with it: every route of the
   * workspace stopped answering, and the only way out was to end the
   * process. And a module that was uploaded is not trusted — so anybody
   * who could reach the upload route could end the server with a few
   * bytes.
   *
   * The answer of the host reaches the thread through a buffer the two of
   * them share — because the thread is inside the call of the module and
   * cannot read its own messages while it waits for the answer.
   *
   * The deadline is kept twice: once in the thread, which waits for the
   * answer of the host, and once here, on the wall clock of the server.
   * So a module that holds its own thread still cannot hold the request
   * for ever.
   */
  private async runInWorker(request: {
    mode: 'dispatch';
    wasmBytes: Uint8Array;
    opcode: number;
    arg: number;
    capabilities: number;
    timeoutMs: number;
    refused: string;
    onSyscall?: (opcode: number, arg: number) => number;
  }): Promise<WasmWorkerAnswer> {
    const state = new SharedArrayBuffer(32);
    const view = new Int32Array(state);

    const worker = new Worker(WASM_DISPATCH_WORKER_SOURCE, {
      eval: true,
      workerData: {
        wasmBytes: request.wasmBytes,
        opcode: request.opcode,
        arg: request.arg,
        timeoutMs: request.timeoutMs,
        capabilities: request.capabilities,
        state,
        mode: request.mode,
        maxMemoryPages: WASM_MAX_MEMORY_PAGES,
        maxMemoryGrowPages: WASM_MAX_MEMORY_GROW_PAGES,
      },
    });

    try {
      return await new Promise<WasmWorkerAnswer>((resolve, reject) => {
        // The deadline of the wall clock of the server — the last net.
        // A module that holds its own thread cannot hold the request.
        const timer = setTimeout(() => {
          reject(new Error(request.refused));
        }, request.timeoutMs);

        const settle = (fn: () => void): void => {
          clearTimeout(timer);
          fn();
        };

        // The thread is told when it cannot be started at all — so a
        // refusal says why, instead of waiting for the deadline.
        worker.on('error', (err: Error) => {
          settle(() =>
            reject(new Error(`The thread of the module could not be started: ${err.message}`))
          );
        });
        worker.on('exit', (code) => {
          settle(() =>
            reject(new Error(`The thread of the module ended before it answered (${code}).`))
          );
        });

        worker.on(
          'message',
          (answer: WasmWorkerAnswer & { type?: string; seq?: number; opcode?: number; arg?: number }) => {
            // The module asks the host about a call it makes. The answer
            // goes back through the buffer the two of them share — the
            // thread cannot read its own messages while it waits.
            if (answer.type === 'syscall') {
              const seq = answer.seq ?? 0;
              let value = -403;
              try {
                value = request.onSyscall
                  ? request.onSyscall(answer.opcode ?? 0, answer.arg ?? 0)
                  : -403;
              } catch {
                value = -403;
              }
              Atomics.store(view, 4, value);
              // The sequence moves on, so the wait of the thread ends.
              Atomics.add(view, 1, 1);
              Atomics.notify(view, 1);
              return;
            }

            settle(() => {
              if (answer.ok) resolve(answer);
              else reject(new Error(answer.reason ?? 'The module could not be called.'));
            });
          }
        );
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

