import crypto from 'node:crypto';
import {
  instantiateCraftWasmBytes,
  WASM_CAPABILITY_EVENT_EMIT,
  WASM_CAPABILITY_IDENTITY,
  WASM_CAPABILITY_ORM_READ,
  WASM_CAPABILITY_ORM_WRITE,
  WASM_CAPABILITY_UI_RENDER,
  type CraftWasmDescriptor,
  type CraftWasmInstanceHandle,
} from '@craft/kernel';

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
      const permitted = isOpcodePermitted(sysOp, mod.capabilities);
      const authorized = permitted && (onSyscall ? onSyscall(sysOp, sysArg) : true);
      lastSyscall = { opcode: sysOp, arg: sysArg, authorized };
      if (!authorized) {
        return -403;
      }
      return onAuthorizedSyscall ? onAuthorizedSyscall(sysOp, sysArg) : 1;
    });

    const resultCode = handle.dispatchIntent(opcode, arg);
    return {
      resultCode,
      syscall: lastSyscall,
      handle,
    };
  }
}

function isOpcodePermitted(opcode: number, capabilities: number): boolean {
  // Opcode bands:
  //   1xx = UI/telemetry ping
  //   2xx = ORM read
  //   3xx = ORM write
  //   4xx = EventBus emit
  //   5xx = Identity / Auth verify
  //
  // Every band is checked against a capability. An opcode outside the known
  // bands is refused rather than allowed, so a module cannot reach a syscall
  // it was never granted.
  if (opcode >= 100 && opcode < 200) {
    return (capabilities & WASM_CAPABILITY_UI_RENDER) !== 0;
  }
  if (opcode >= 200 && opcode < 300) {
    return (capabilities & WASM_CAPABILITY_ORM_READ) !== 0;
  }
  if (opcode >= 300 && opcode < 400) {
    return (capabilities & WASM_CAPABILITY_ORM_WRITE) !== 0;
  }
  if (opcode >= 400 && opcode < 500) {
    return (capabilities & WASM_CAPABILITY_EVENT_EMIT) !== 0;
  }
  if (opcode >= 500 && opcode < 600) {
    return (capabilities & WASM_CAPABILITY_IDENTITY) !== 0;
  }
  return false;
}
