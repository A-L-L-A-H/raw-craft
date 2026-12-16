import type { AddonDefinition } from './types.ts';

/* ========================================================================= */
/* CRAFT WASM COMPONENT ABI (SAFE DECLARATIVE UI + HOST SYSCALLS)          */
/* ========================================================================= */

export type CraftWasmPluginKind =
  | 'system-auth'
  | 'system-i18n'
  | 'world'
  | 'bundle'
  /** A module somebody uploaded, which is not part of the shipped catalogue. */
  | 'third-party';

export const WASM_CAPABILITY_UI_RENDER = 1 << 0;
export const WASM_CAPABILITY_ORM_READ = 1 << 1;
export const WASM_CAPABILITY_ORM_WRITE = 1 << 2;
export const WASM_CAPABILITY_EVENT_EMIT = 1 << 3;
export const WASM_CAPABILITY_IDENTITY = 1 << 4;

/**
 * Whether a module that was given these capabilities may make this call.
 *
 * Opcode bands:
 *   1xx = UI/telemetry ping
 *   2xx = ORM read
 *   3xx = ORM write
 *   4xx = EventBus emit
 *   5xx = Identity / Auth verify
 *
 * Every band is checked against a capability. An opcode outside the
 * known bands is refused rather than allowed, so a module cannot reach a
 * syscall it was never granted.
 *
 * The rule lives here so the host and the thread that makes the call of
 * a module hold to the same one — the host used to have its own copy,
 * and the thread had none at all.
 */
export function isWasmOpcodePermitted(opcode: number, capabilities: number): boolean {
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

export interface CraftWasmViewMetric {
  label: string;
  value: string;
  accent?: 'signal' | 'acid' | 'ink' | 'rust';
}

export interface CraftWasmViewKvItem {
  key: string;
  value: string;
}

export interface CraftWasmViewField {
  name: string;
  label: string;
  type: 'text' | 'password' | 'email' | 'select';
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
}

/**
 * Pure declarative JSON AST emitted from WASM linear memory.
 * Zero raw HTML or script strings — rendered strictly through @craft/ui React primitives.
 */
export type CraftWasmViewNode =
  | {
      kind: 'panel';
      title: string;
      subtitle?: string;
      badge?: string;
      children: CraftWasmViewNode[];
    }
  | {
      kind: 'metric-strip';
      metrics: CraftWasmViewMetric[];
    }
  | {
      kind: 'text';
      body: string;
      tone?: 'default' | 'muted' | 'mono';
    }
  | {
      kind: 'alert';
      tone: 'info' | 'success' | 'warning' | 'danger';
      title?: string;
      body: string;
    }
  | {
      kind: 'kv-list';
      items: CraftWasmViewKvItem[];
    }
  | {
      kind: 'table';
      columns: Array<{ key: string; label: string }>;
      rows: Array<Record<string, string | number | boolean>>;
    }
  | {
      kind: 'button';
      label: string;
      intent: string;
      opcode?: number;
      variant?: 'primary' | 'ink' | 'paper' | 'acid';
      payload?: Record<string, string | number | boolean>;
    }
  | {
      kind: 'form';
      submitLabel: string;
      intent: string;
      opcode?: number;
      fields: CraftWasmViewField[];
    };

export interface CraftWasmDescriptor {
  abiVersion: 1;
  pluginId: string;
  name: string;
  version: string;
  kind: CraftWasmPluginKind;
  worldSlug?: string | null;
  summary: string;
  capabilities: number;
  intents: Array<{
    intent: string;
    opcode: number;
    label: string;
    description: string;
  }>;
  view: CraftWasmViewNode;
}

export interface CraftWasmInstanceHandle {
  abiVersion: number;
  capabilities: number;
  descriptor: CraftWasmDescriptor;
  dispatchIntent: (opcode: number, arg?: number) => number;
  wasmSizeBytes: number;
}

export interface MarketplacePluginCatalogItem {
  id: string;
  name: string;
  version: string;
  kind: CraftWasmPluginKind;
  worldSlug: string | null;
  continent: string | null;
  category: string;
  description: string;
  depends: string[];
  coreProtected: boolean;
  installed: boolean;
  enabled: boolean;
  sha256: string;
  sizeBytes: number;
  abiVersion: 1;
  modelsCount: number;
  slotsCount: number;
  capabilities: string[];
}

/**
 * Where an installed plugin came from.
 *
 * A plugin from the catalogue is compiled into the server. An uploaded one
 * carries its own module, so it is kept apart from the shipped ones and it
 * can be told apart from them at any time.
 */
export type InstalledPluginSource = 'catalog' | 'upload';

export interface InstalledPluginRecord {
  id: string;
  name: string;
  version: string;
  kind: CraftWasmPluginKind;
  worldSlug: string | null;
  enabled: boolean;
  coreProtected: boolean;
  sha256: string;
  sizeBytes: number;
  installedAt: string;
  addonManifest?: AddonDefinition;
  /** Where the plugin came from. */
  source?: InstalledPluginSource;
}

/* ========================================================================= */
/* LEB128 + VALID IEEE/WEBASSEMBLY MVP BINARY ENCODER                        */
/* ========================================================================= */

const WASM_DESCRIPTOR_OFFSET = 1024;

function writeUnsignedLeb128(value: number): number[] {
  const out: number[] = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return out;
}

function writeSignedLeb128(value: number): number[] {
  const out: number[] = [];
  let v = value | 0;
  let more = true;
  while (more) {
    let byte = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (byte & 0x40) === 0) || (v === -1 && (byte & 0x40) !== 0)) {
      more = false;
    } else {
      byte |= 0x80;
    }
    out.push(byte);
  }
  return out;
}

function encodeSection(sectionId: number, payload: number[]): number[] {
  return [sectionId, ...writeUnsignedLeb128(payload.length), ...payload];
}

function encodeString(text: string): number[] {
  const bytes = new TextEncoder().encode(text);
  return [...writeUnsignedLeb128(bytes.length), ...bytes];
}

function encodeI32ConstFnBody(val: number): number[] {
  const body = [0x00, 0x41, ...writeSignedLeb128(val), 0x0b];
  return [...writeUnsignedLeb128(body.length), ...body];
}

function encodeSyscallForwardFnBody(): number[] {
  // local.get 0, local.get 1, call 0 (imported craft_host.syscall), end
  const body = [0x00, 0x20, 0x00, 0x20, 0x01, 0x10, 0x00, 0x0b];
  return [...writeUnsignedLeb128(body.length), ...body];
}

/**
 * Builds a real, executable IEEE WebAssembly MVP `.wasm` binary containing:
 * - Imported host syscall: `craft_host.syscall(i32, i32) -> i32`
 * - Exported linear `memory` (sized to hold the UTF-8 descriptor JSON at offset 1024)
 * - Exported `craft_abi_version() -> i32`
 * - Exported `craft_capabilities() -> i32`
 * - Exported `craft_ui_ptr() -> i32`
 * - Exported `craft_ui_len() -> i32`
 * - Exported `craft_dispatch_intent(i32, i32) -> i32`
 */
export function buildCraftWasmBinary(descriptor: CraftWasmDescriptor): Uint8Array {
  const jsonText = JSON.stringify(descriptor);
  const jsonBytes = Array.from(new TextEncoder().encode(jsonText));
  const totalBytesNeeded = WASM_DESCRIPTOR_OFFSET + jsonBytes.length + 256;
  const minPages = Math.max(1, Math.ceil(totalBytesNeeded / 65536));

  // 1. Type Section (id=1):
  //    type 0: () -> i32
  //    type 1: (i32, i32) -> i32
  const typeSection = encodeSection(1, [
    0x02,
    0x60,
    0x00,
    0x01,
    0x7f,
    0x60,
    0x02,
    0x7f,
    0x7f,
    0x01,
    0x7f,
  ]);

  // 2. Import Section (id=2): craft_host.syscall : func (type 1)
  const importSection = encodeSection(2, [
    0x01,
    ...encodeString('craft_host'),
    ...encodeString('syscall'),
    0x00,
    0x01,
  ]);

  // 3. Function Section (id=3): 5 local functions
  //    func 1 -> type 0 (craft_abi_version)
  //    func 2 -> type 0 (craft_capabilities)
  //    func 3 -> type 0 (craft_ui_ptr)
  //    func 4 -> type 0 (craft_ui_len)
  //    func 5 -> type 1 (craft_dispatch_intent)
  const funcSection = encodeSection(3, [0x05, 0x00, 0x00, 0x00, 0x00, 0x01]);

  // 4. Memory Section (id=5): 1 memory with minPages
  const memorySection = encodeSection(5, [0x01, 0x00, ...writeUnsignedLeb128(minPages)]);

  // 5. Export Section (id=7)
  const exports: Array<[string, number, number]> = [
    ['memory', 0x02, 0],
    ['craft_abi_version', 0x00, 1],
    ['craft_capabilities', 0x00, 2],
    ['craft_ui_ptr', 0x00, 3],
    ['craft_ui_len', 0x00, 4],
    ['craft_dispatch_intent', 0x00, 5],
  ];
  const exportPayload: number[] = [exports.length];
  for (const [name, kind, idx] of exports) {
    exportPayload.push(...encodeString(name), kind, ...writeUnsignedLeb128(idx));
  }
  const exportSection = encodeSection(7, exportPayload);

  // 6. Code Section (id=10)
  const codeSection = encodeSection(10, [
    0x05,
    ...encodeI32ConstFnBody(descriptor.abiVersion),
    ...encodeI32ConstFnBody(descriptor.capabilities),
    ...encodeI32ConstFnBody(WASM_DESCRIPTOR_OFFSET),
    ...encodeI32ConstFnBody(jsonBytes.length),
    ...encodeSyscallForwardFnBody(),
  ]);

  // 7. Data Section (id=11): active segment at mem 0, offset 1024
  const dataSegment = [
    0x01,
    0x00,
    0x41,
    ...writeSignedLeb128(WASM_DESCRIPTOR_OFFSET),
    0x0b,
    ...writeUnsignedLeb128(jsonBytes.length),
    ...jsonBytes,
  ];
  const dataSection = encodeSection(11, dataSegment);

  return new Uint8Array([
    0x00,
    0x61,
    0x73,
    0x6d, // "\0asm"
    0x01,
    0x00,
    0x00,
    0x00, // version 1
    ...typeSection,
    ...importSection,
    ...funcSection,
    ...memorySection,
    ...exportSection,
    ...codeSection,
    ...dataSection,
  ]);
}

export function encodeWasmBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

export function decodeWasmBase64(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function computeSha256HexWeb(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function instantiateCraftWasmBytes(
  wasmBytes: Uint8Array,
  onSyscall?: (opcode: number, arg: number) => number
): Promise<CraftWasmInstanceHandle> {
  const moduleBytes = new Uint8Array(wasmBytes.byteLength);
  moduleBytes.set(wasmBytes);

  if (!WebAssembly.validate(moduleBytes)) {
    throw new Error('Invalid WebAssembly component binary.');
  }

  const { instance } = await WebAssembly.instantiate(moduleBytes.buffer, {
    craft_host: {
      syscall: (opcode: number, arg: number) => (onSyscall ? onSyscall(opcode, arg) : 0),
    },
  });

  const exports = instance.exports as {
    memory?: WebAssembly.Memory;
    craft_abi_version?: () => number;
    craft_capabilities?: () => number;
    craft_ui_ptr?: () => number;
    craft_ui_len?: () => number;
    craft_dispatch_intent?: (opcode: number, arg: number) => number;
  };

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
    throw new Error(`Unsupported CRAFT WASM ABI version: ${abiVersion}`);
  }

  const ptr = exports.craft_ui_ptr();
  const len = exports.craft_ui_len();
  const memView = new Uint8Array(exports.memory.buffer, ptr, len);
  const descriptor = JSON.parse(new TextDecoder().decode(memView)) as CraftWasmDescriptor;

  return {
    abiVersion,
    capabilities: exports.craft_capabilities ? exports.craft_capabilities() : descriptor.capabilities,
    descriptor,
    dispatchIntent: (opcode: number, arg = 0) => exports.craft_dispatch_intent!(opcode, arg),
    wasmSizeBytes: wasmBytes.byteLength,
  };
}
