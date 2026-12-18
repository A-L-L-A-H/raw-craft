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

/* ========================================================================= */
/* THE SIZE OF THE MEMORY OF A MODULE                                        */
/* ========================================================================= */

/**
 * A page of the memory of a module is 64 KiB.
 */
export const WASM_PAGE_BYTES = 64 * 1024;

/**
 * The most memory a module may ask for.
 *
 * A module of the workspace is a set of views and a few calls — so it
 * needs very little. A module that asks for a memory of hundreds of
 * megabytes is not doing something the workspace needs: it is asking the
 * machine for memory it will never use, and the machine may not have it.
 *
 * 16 MiB is 256 pages — and it is more than the largest module of the
 * catalogue needs.
 */
export const WASM_MAX_MEMORY_PAGES = 256;

/**
 * The most memory a module may grow to while it runs.
 *
 * The memory a module declares is the memory it is given. A module that
 * grows its memory asks for more — and it may not ask for more than the
 * ceiling, or the machine runs out of memory while the module is still
 * running.
 */
export const WASM_MAX_MEMORY_GROW_PAGES = WASM_MAX_MEMORY_PAGES;

/**
 * Reads the memory a module declares, without running it.
 *
 * The size of the memory is read out of the binary of the module — the
 * section of the memory — so a module that asks for a memory of
 * gigabytes is refused before anything is made of it. A module that is
 * made first and refused afterwards has already asked the machine for
 * the memory.
 *
 * The read is of the bytes of the module alone: nothing of the module is
 * run, so nothing of it can hold the thread that reads it.
 */
export function readDeclaredWasmMemoryPages(wasmBytes: Uint8Array): number | null {
  const bytes = wasmBytes;
  if (bytes.byteLength < 8) return null;
  // The magic number and the version of the binary.
  if (
    bytes[0] !== 0x00 ||
    bytes[1] !== 0x61 ||
    bytes[2] !== 0x73 ||
    bytes[3] !== 0x6d
  ) {
    return null;
  }

  let offset = 8;
  while (offset < bytes.byteLength) {
    const sectionId = bytes[offset];
    offset += 1;
    const size = readUnsignedLeb128(bytes, offset);
    if (size === null) return null;
    offset += size.bytes;
    const sectionStart = offset;
    const sectionEnd = sectionStart + size.value;
    if (sectionEnd > bytes.byteLength) return null;

    // The section of the memory is the fifth one.
    if (sectionId === 5) {
      const count = readUnsignedLeb128(bytes, sectionStart);
      if (count === null || count.value < 1) return null;
      const limits = readUnsignedLeb128(bytes, sectionStart + count.bytes);
      if (limits === null) return null;
      // The flag of the limits says whether a maximum is named: 0x00 is a
      // minimum alone, 0x01 is a minimum and a maximum.
      const flags = limits.value;
      const minimum = readUnsignedLeb128(bytes, sectionStart + count.bytes + limits.bytes);
      if (minimum === null) return null;
      if (flags === 0x01) {
        const maximum = readUnsignedLeb128(
          bytes,
          sectionStart + count.bytes + limits.bytes + minimum.bytes
        );
        if (maximum === null) return null;
      }
      return minimum.value;
    }

    offset = sectionEnd;
  }
  return null;
}

/**
 * Whether a module may be given the memory it asks for.
 *
 * The memory a module declares has to be inside the ceiling, and the
 * memory it may grow to has to be inside it as well.
 */
export function isWasmMemoryWithinBounds(wasmBytes: Uint8Array): {
  ok: boolean;
  declaredPages: number | null;
  maxPages: number | null;
  reason?: string;
} {
  const declaredPages = readDeclaredWasmMemoryPages(wasmBytes);
  const maxPages = readDeclaredWasmMaximumPages(wasmBytes);

  if (declaredPages !== null && declaredPages > WASM_MAX_MEMORY_PAGES) {
    return {
      ok: false,
      declaredPages,
      maxPages,
      reason: `The module asks for ${declaredPages} pages of memory (${Math.round(
        (declaredPages * WASM_PAGE_BYTES) / (1024 * 1024)
      )} MiB), and the most a module may hold is ${WASM_MAX_MEMORY_PAGES} pages (${Math.round(
        (WASM_MAX_MEMORY_PAGES * WASM_PAGE_BYTES) / (1024 * 1024)
      )} MiB).`,
    };
  }
  if (maxPages !== null && maxPages > WASM_MAX_MEMORY_GROW_PAGES) {
    return {
      ok: false,
      declaredPages,
      maxPages,
      reason: `The module may grow its memory to ${maxPages} pages (${Math.round(
        (maxPages * WASM_PAGE_BYTES) / (1024 * 1024)
      )} MiB), and the most a module may grow to is ${WASM_MAX_MEMORY_GROW_PAGES} pages (${Math.round(
        (WASM_MAX_MEMORY_GROW_PAGES * WASM_PAGE_BYTES) / (1024 * 1024)
      )} MiB).`,
    };
  }
  return { ok: true, declaredPages, maxPages };
}

/**
 * The most memory a module may grow to, as the binary declares it.
 *
 * A module that does not name a maximum may grow as far as the machine
 * allows — so the ceiling of the host is the one that holds.
 */
export function readDeclaredWasmMaximumPages(wasmBytes: Uint8Array): number | null {
  const bytes = wasmBytes;
  if (bytes.byteLength < 8) return null;

  let offset = 8;
  while (offset < bytes.byteLength) {
    const sectionId = bytes[offset];
    offset += 1;
    const size = readUnsignedLeb128(bytes, offset);
    if (size === null) return null;
    offset += size.bytes;
    const sectionStart = offset;
    const sectionEnd = sectionStart + size.value;
    if (sectionEnd > bytes.byteLength) return null;

    if (sectionId === 5) {
      const count = readUnsignedLeb128(bytes, sectionStart);
      if (count === null || count.value < 1) return null;
      const limits = readUnsignedLeb128(bytes, sectionStart + count.bytes);
      if (limits === null) return null;
      if (limits.value !== 0x01) return null;
      const minimum = readUnsignedLeb128(bytes, sectionStart + count.bytes + limits.bytes);
      if (minimum === null) return null;
      const maximum = readUnsignedLeb128(
        bytes,
        sectionStart + count.bytes + limits.bytes + minimum.bytes
      );
      if (maximum === null) return null;
      return maximum.value;
    }

    offset = sectionEnd;
  }
  return null;
}

/**
 * Reads an unsigned number of the LEB128 encoding.
 *
 * The number of bytes it takes is returned with the number, because the
 * caller has to know where the next thing begins.
 */
function readUnsignedLeb128(
  bytes: Uint8Array,
  start: number
): { value: number; bytes: number } | null {
  let result = 0;
  let shift = 0;
  let index = start;
  while (index < bytes.byteLength) {
    const byte = bytes[index];
    result += (byte & 0x7f) * 2 ** shift;
    index += 1;
    if ((byte & 0x80) === 0) {
      return { value: result, bytes: index - start };
    }
    shift += 7;
    if (shift > 35) return null;
  }
  return null;
}

/**
 * Puts bytes into a buffer of their own.
 *
 * The engine takes a buffer, and a view over a buffer that is shared is
 * not one — so the bytes are copied into a buffer that belongs to them
 * alone.
 */
function copyIntoOwnBuffer(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

/**
 * Holds the memory of a module inside the ceiling.
 *
 * The ceiling is put into the binary of the module — so the module
 * itself cannot grow its memory past it. A module that asks for more
 * than the ceiling is told by the engine that it may not — so the memory
 * is never asked for in the first place.
 *
 * The check of the memory that is read afterwards is the second net: a
 * module that reached the memory some other way is still seen.
 */
export function capWasmMemoryLimits(
  wasmBytes: Uint8Array,
  maxPages: number = WASM_MAX_MEMORY_GROW_PAGES
): Uint8Array<ArrayBuffer> {
  const bytes = wasmBytes;
  if (bytes.byteLength < 8) return copyIntoOwnBuffer(bytes);

  const sections: number[][] = [];
  let offset = 8;
  while (offset < bytes.byteLength) {
    const sectionId = bytes[offset];
    offset += 1;
    const size = readUnsignedLeb128(bytes, offset);
    if (size === null) return copyIntoOwnBuffer(bytes);
    offset += size.bytes;
    const sectionStart = offset;
    const sectionEnd = sectionStart + size.value;
    if (sectionEnd > bytes.byteLength) return copyIntoOwnBuffer(bytes);
    sections.push([sectionId, ...bytes.slice(sectionStart, sectionEnd)]);
    offset = sectionEnd;
  }

  const out: number[] = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  for (const section of sections) {
    const sectionId = section[0];
    const payload = section.slice(1);

    if (sectionId !== 5) {
      out.push(sectionId, ...writeUnsignedLeb128(payload.length), ...payload);
      continue;
    }

    // The section of the memory: the number of memories, and the limits
    // of each of them. The maximum of each is held inside the ceiling.
    const capped: number[] = [];
    let index = 0;
    const count = readUnsignedLeb128(Uint8Array.from(payload), index);
    if (count === null) {
      out.push(sectionId, ...writeUnsignedLeb128(payload.length), ...payload);
      continue;
    }
    capped.push(...writeUnsignedLeb128(count.value));
    index += count.bytes;

    for (let memory = 0; memory < count.value; memory += 1) {
      const flags = readUnsignedLeb128(Uint8Array.from(payload), index);
      if (flags === null) return copyIntoOwnBuffer(bytes);
      index += flags.bytes;
      const minimum = readUnsignedLeb128(Uint8Array.from(payload), index);
      if (minimum === null) return copyIntoOwnBuffer(bytes);
      index += minimum.bytes;

      // The flag of the limits says whether a maximum is named.
      const hasMaximum = flags.value === 0x01;
      let maximum = 0;
      if (hasMaximum) {
        const read = readUnsignedLeb128(Uint8Array.from(payload), index);
        if (read === null) return copyIntoOwnBuffer(bytes);
        index += read.bytes;
        maximum = read.value;
      }

      // The ceiling is the smaller of the maximum the module names and
      // the ceiling of the host — and a module that names no maximum is
      // given the ceiling of the host.
      const held = Math.min(hasMaximum ? maximum : maxPages, maxPages);
      capped.push(0x01, ...writeUnsignedLeb128(minimum.value), ...writeUnsignedLeb128(held));
    }

    out.push(sectionId, ...writeUnsignedLeb128(capped.length), ...capped);
  }

  // The bytes are put into a buffer of their own — the engine takes a
  // buffer, and a view over a shared buffer is not one.
  const result = new Uint8Array(new ArrayBuffer(out.length));
  result.set(out);
  return result;
}

/**
 * Makes a module of the CRAFT ABI, and refuses one that is too big.
 *
 * The memory a module declares is checked before the module is made —
 * so a module that asks for a memory of gigabytes never asks the
 * machine for it.
 */
export async function instantiateCraftWasmBytes(
  wasmBytes: Uint8Array,
  onSyscall?: (opcode: number, arg: number) => number
): Promise<CraftWasmInstanceHandle> {
  const moduleBytes = new Uint8Array(wasmBytes.byteLength);
  moduleBytes.set(wasmBytes);

  if (!WebAssembly.validate(moduleBytes)) {
    throw new Error('Invalid WebAssembly component binary.');
  }

  // The memory is checked before the module is made — a module that asks
  // for a memory of gigabytes has to be refused before the machine is
  // asked for it.
  const bounds = isWasmMemoryWithinBounds(moduleBytes);
  if (!bounds.ok) {
    throw new Error(bounds.reason ?? 'The module asks for more memory than it may hold.');
  }

  // And the memory the module may grow to is held inside the ceiling —
  // so the module itself cannot ask for more than it may have.
  const cappedBytes = capWasmMemoryLimits(moduleBytes);
  if (!WebAssembly.validate(cappedBytes)) {
    throw new Error('Invalid WebAssembly component binary.');
  }

  // The bytes are copied into a buffer of their own — the engine takes
  // a buffer, and a view over a shared buffer is not one.
  const cappedBuffer = new ArrayBuffer(cappedBytes.byteLength);
  new Uint8Array(cappedBuffer).set(cappedBytes);

  const { instance } = await WebAssembly.instantiate(cappedBuffer, {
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
