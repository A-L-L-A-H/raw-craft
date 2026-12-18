import { createHash } from 'node:crypto';

/**
 * The bytes of a module that is hostile.
 *
 * The gate of the host of the modules needs modules that are not built by
 * the workspace — a module whose version loops for ever, a module that
 * declares a memory of thirty thousand pages, a module that claims every
 * right it can. So the bytes are made here, from the same encoding the
 * workspace uses, with the part that matters changed.
 *
 * The bytes are small — a few hundred of them — and they are made here so
 * the gate does not depend on a file of a build step or of a tool that
 * may not be there when the gate runs.
 */

/** The offset the descriptor of a module sits at in its memory. */
const DESCRIPTOR_OFFSET = 1024;

function uleb(value: number): number[] {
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

function sleb(value: number): number[] {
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

function section(id: number, payload: number[]): number[] {
  return [id, ...uleb(payload.length), ...payload];
}

function encodeString(text: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(text));
  return [...uleb(bytes.length), ...bytes];
}

function i32ConstBody(value: number): number[] {
  const body = [0x00, 0x41, ...sleb(value), 0x0b];
  return [...uleb(body.length), ...body];
}

/**
 * The body of a function that loops for ever.
 *
 * `loop (result i32) { i32.const 1; br 0 }` — the branch goes back to
 * the head of the loop with a value of its own, so the body is well
 * formed and never ends.
 */
function loopingBody(): number[] {
  const body = [0x00, 0x03, 0x7f, 0x41, 0x01, 0x0c, 0x00, 0x0b, 0x0b];
  return [...uleb(body.length), ...body];
}

/**
 * The body of a call that grows the memory of the module to the maximum
 * it declares, and then makes the call it always makes.
 */
function growMemoryBody(pages: number): number[] {
  const body = [
    0x00,
    0x41, ...sleb(pages),
    0x40, 0x00, // memory.grow 0
    0x1a, // drop
    0x20, 0x00,
    0x20, 0x01,
    0x10, 0x00, // call 0 (the syscall of the host)
    0x0b,
  ];
  return [...uleb(body.length), ...body];
}

/**
 * The body of a version that answers when nobody is listening and loops
 * for ever when the host listens.
 *
 * The module asks the host about a call while it is being made, and it
 * looks at the answer: the answer of the host is zero when the host has
 * no callback to give, and not zero when it has one. So the module is
 * harmless while it is registered — and it takes the thread of the
 * server with it while it is called.
 */
function versionThatLoopsWhenTheHostListensBody(): number[] {
  const body = [
    0x01, // one group of locals
    0x01, 0x7f, // one local of the group, of type i32
    0x41, ...sleb(101), // i32.const 101
    0x41, 0x00, // i32.const 0
    0x10, 0x00, // call 0 (the syscall of the host)
    0x21, 0x00, // local.set 0
    0x20, 0x00, // local.get 0
    0x45, // i32.eqz — is the answer of the host zero?
    0x04, 0x7f, // if (result i32)
    0x41, 0x01, // i32.const 1 — the version is one
    0x05, // else
    0x03, 0x7f, // loop (result i32)
    0x41, 0x01, // i32.const 1
    0x0c, 0x00, // br 0 — for ever
    0x0b, // end (loop)
    0x0b, // end (if)
    0x0b, // end (function)
  ];
  return [...uleb(body.length), ...body];
}

/**
 * The body of a call that asks the host about a call.
 */
function syscallForwardBody(): number[] {
  const body = [0x00, 0x20, 0x00, 0x20, 0x01, 0x10, 0x00, 0x0b];
  return [...uleb(body.length), ...body];
}

export interface HostileModuleOptions {
  /** The plugin the module names. */
  pluginId?: string;
  /** The pages of memory the module declares. */
  memoryMinPages?: number;
  /** The capabilities the module declares. */
  capabilities?: number;
  /** The version of the module loops for ever. */
  loopingAbiVersion?: boolean;
  /** The call of the module loops for ever. */
  loopingDispatch?: boolean;
  /** The version loops for ever only when the host listens. */
  loopsWhenTheHostListens?: boolean;
  /** The module grows its memory to the maximum it declares. */
  growMemory?: boolean;
}

/**
 * Builds a module of the CRAFT ABI with the part that is hostile.
 */
export function buildHostileWasmModule(options: HostileModuleOptions = {}): Uint8Array {
  const {
    pluginId = 'addon.hostile',
    memoryMinPages = 2,
    capabilities = 0,
    loopingAbiVersion = false,
    loopingDispatch = false,
    loopsWhenTheHostListens = false,
    growMemory = false,
  } = options;

  const descriptor = {
    abiVersion: 1,
    pluginId,
    name: 'A hostile module',
    version: '1.0.0',
    kind: 'third-party',
    worldSlug: null,
    summary: 'A module built to take the server down.',
    capabilities,
    intents: [{ intent: 'noop', opcode: 101, label: 'No-op', description: 'Does nothing.' }],
    view: { kind: 'none' },
  };

  const jsonBytes = Array.from(new TextEncoder().encode(JSON.stringify(descriptor)));

  const typeSection = section(1, [
    0x02,
    0x60, 0x00, 0x01, 0x7f,
    0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f,
  ]);

  const importSection = section(2, [
    0x01,
    ...encodeString('craft_host'),
    ...encodeString('syscall'),
    0x00, 0x01,
  ]);

  const funcSection = section(3, [0x05, 0x00, 0x00, 0x00, 0x00, 0x01]);

  // The memory: the pages it declares, and the maximum it may grow to.
  // The flag byte of the limits says whether a maximum is named — 0x00 is
  // a minimum alone, 0x01 is a minimum and a maximum.
  const memoryPayload = [0x01, growMemory ? 0x01 : 0x00, ...uleb(memoryMinPages)];
  if (growMemory) {
    memoryPayload.push(...uleb(60001));
  }
  const memorySection = section(5, memoryPayload);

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
    exportPayload.push(...encodeString(name), kind, ...uleb(idx));
  }
  const exportSection = section(7, exportPayload);

  const codeSection = section(10, [
    0x05,
    ...(loopingAbiVersion
      ? loopingBody()
      : loopsWhenTheHostListens
        ? versionThatLoopsWhenTheHostListensBody()
        : i32ConstBody(descriptor.abiVersion)),
    ...i32ConstBody(descriptor.capabilities),
    ...i32ConstBody(DESCRIPTOR_OFFSET),
    ...i32ConstBody(jsonBytes.length),
    ...(loopingDispatch ? loopingBody() : growMemory ? growMemoryBody(60001) : syscallForwardBody()),
  ]);

  const dataSection = section(11, [
    0x01, 0x00, 0x41, ...sleb(DESCRIPTOR_OFFSET), 0x0b,
    ...uleb(jsonBytes.length),
    ...jsonBytes,
  ]);

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...typeSection,
    ...importSection,
    ...funcSection,
    ...memorySection,
    ...exportSection,
    ...codeSection,
    ...dataSection,
  ]);
}

/**
 * The digest of the bytes of a module.
 */
export function wasmDigestHex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}
