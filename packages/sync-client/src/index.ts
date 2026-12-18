import { RBAC_CONTRACT, SYNC_PROTOCOL_CONTRACT } from '@craft/contracts';

export interface ParsedHlc {
  physicalMs: number;
  counter: number;
  deviceId: string;
}

export interface SyncMutation {
  mutationId: string;
  model: string;
  recordId: string;
  workspaceId: string;
  op: 'upsert' | 'delete';
  values?: Record<string, unknown>;
  hlc: string;
  deviceId: string;
  baseRev?: number;
}

export interface SyncMergeDecision {
  outcome: 'applied' | 'ignored_stale' | 'conflict_review';
  winningHlc: string;
  reason: string;
}

/**
 * The outcomes a decision of a merge may have.
 */
const SYNC_MERGE_OUTCOMES = new Set(['applied', 'ignored_stale', 'conflict_review']);

/**
 * Whether an answer is a decision of a merge.
 *
 * The answer comes from another plane — and it is used as it is. So it
 * used to be taken as a decision even when it carried no outcome — and
 * the outcome was written to the log of the changes, where it may not be
 * empty. So every change of the workspace was refused, and the message
 * of the database went to the caller.
 *
 * So the answer is checked here — and an answer that is not a decision
 * is not taken.
 */
export function isSyncMergeDecision(value: unknown): value is SyncMergeDecision {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SyncMergeDecision>;
  if (typeof candidate.outcome !== 'string') return false;
  if (!SYNC_MERGE_OUTCOMES.has(candidate.outcome)) return false;
  if (typeof candidate.winningHlc !== 'string') return false;
  if (typeof candidate.reason !== 'string') return false;
  return true;
}

/**
 * Monotonic Hybrid Logical Clock (HLC) matching `contracts/sync-protocol.json`
 * and `crates/craft-sync-core`.
 * Format: `<13-digit-epoch-ms>#<4-digit-counter>@<device-id>`
 */
export class HybridLogicalClock {
  private lastPhysicalMs = 0;
  private counter = 0;
  readonly deviceId: string;

  constructor(deviceId = 'node-local') {
    this.deviceId = deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'node-local';
  }

  tick(nowMs = Date.now()): string {
    if (nowMs > this.lastPhysicalMs) {
      this.lastPhysicalMs = nowMs;
      this.counter = 0;
    } else {
      this.counter += 1;
    }
    return formatHlc(this.lastPhysicalMs, this.counter, this.deviceId);
  }

  receive(remoteHlc: string, nowMs = Date.now()): string {
    const parsed = parseHlc(remoteHlc);
    if (!parsed) {
      return this.tick(nowMs);
    }
    const maxPhysical = Math.max(nowMs, this.lastPhysicalMs, parsed.physicalMs);
    if (maxPhysical === this.lastPhysicalMs && maxPhysical === parsed.physicalMs) {
      this.counter = Math.max(this.counter, parsed.counter) + 1;
    } else if (maxPhysical === this.lastPhysicalMs) {
      this.counter += 1;
    } else if (maxPhysical === parsed.physicalMs) {
      this.counter = parsed.counter + 1;
    } else {
      this.counter = 0;
    }
    this.lastPhysicalMs = maxPhysical;
    return formatHlc(this.lastPhysicalMs, this.counter, this.deviceId);
  }
}

export function formatHlc(physicalMs: number, counter: number, deviceId: string): string {
  const msPart = String(Math.max(0, Math.floor(physicalMs))).padStart(13, '0');
  const cntPart = String(Math.max(0, Math.floor(counter))).padStart(4, '0');
  return `${msPart}#${cntPart}@${deviceId}`;
}

export function parseHlc(raw: string): ParsedHlc | null {
  // The clock of a mutation that is not there.
  //
  // It was read as a string without a check — so a mutation without a
  // clock took the whole plane down with it, and the caller was told
  // the server had crashed. It was the body of the caller that was
  // wrong, and the answer had to say so.
  if (typeof raw !== 'string') return null;

  const match = /^(\d{13})#(\d{4})@([a-zA-Z0-9_-]{1,32})$/.exec(raw.trim());
  if (!match) return null;
  return {
    physicalMs: Number(match[1]),
    counter: Number(match[2]),
    deviceId: match[3],
  };
}

/**
 * How far a clock may be from the clock of the server.
 *
 * The protocol declares it, and nothing read it — so a device whose clock
 * was an hour ahead was taken at its word, and its change won against
 * every change of every other device. And it kept winning: the change
 * of the other device was older than the change of the device that was
 * ahead, so it was dropped as stale. So one device with a wrong clock
 * silenced every other device of the workspace.
 */
export const MAX_CLOCK_DRIFT_MS = SYNC_PROTOCOL_CONTRACT.clock.maxDriftMs;

/**
 * Whether a clock is within the drift the protocol allows.
 *
 * A clock that is behind is not refused — a device that was offline for
 * a while has a clock that is older, and its change is the one the
 * server was waiting for.
 *
 * A clock that is ahead is refused — the device is either wrong or
 * trying to be, and either way its change must not win against the
 * changes of the devices whose clocks are right.
 */
export function clockWithinDrift(
  raw: string,
  nowMs: number = Date.now(),
  maxDriftMs: number = MAX_CLOCK_DRIFT_MS
): boolean {
  const parsed = parseHlc(raw);
  if (!parsed) return false;
  return parsed.physicalMs - nowMs <= maxDriftMs;
}

/**
 * The order of two clocks.
 *
 * The device id is compared by its bytes, the way the Rust engine
 * compares it. It used to be compared by the rules of the language, which
 * are not the rules of the bytes — so `'a'` came before `'Z'` here and
 * after it there. The same mutation was therefore applied by one engine
 * and silently dropped by the other, and the write was lost.
 */
export function compareHlc(a: string, b: string): number {
  const pa = parseHlc(a);
  const pb = parseHlc(b);
  if (!pa && !pb) return compareBytes(a, b);
  if (!pa) return -1;
  if (!pb) return 1;
  if (pa.physicalMs !== pb.physicalMs) return pa.physicalMs - pb.physicalMs;
  if (pa.counter !== pb.counter) return pa.counter - pb.counter;
  return compareBytes(pa.deviceId, pb.deviceId);
}

/**
 * The order of two texts, by their bytes.
 *
 * The rules of the language would put `'a'` before `'Z'`; the bytes put
 * `'Z'` before `'a'`. The Rust engine compares the bytes, so this side
 * does the same — otherwise the two engines answer the same question
 * differently and a write is lost.
 */
export function compareBytes(a: string, b: string): number {
  if (a === b) return 0;
  const bytesA = new TextEncoder().encode(a);
  const bytesB = new TextEncoder().encode(b);
  const shared = Math.min(bytesA.length, bytesB.length);
  for (let index = 0; index < shared; index += 1) {
    if (bytesA[index] !== bytesB[index]) {
      return bytesA[index] < bytesB[index] ? -1 : 1;
    }
  }
  return bytesA.length === bytesB.length ? 0 : bytesA.length < bytesB.length ? -1 : 1;
}

const PROTECTED_SLUGS = new Set<string>(
  SYNC_PROTOCOL_CONTRACT.conflictPolicies.financial_authoritative.protectedWorldSlugs
);

/**
 * The tiers the protocol names for the authoritative policy.
 *
 * The protocol says which worlds the authoritative policy applies to — and
 * it says it by their tier, and the tier of a world lives in the contract
 * of the access.
 */
const AUTHORITATIVE_TIERS = new Set<string>(
  SYNC_PROTOCOL_CONTRACT.conflictPolicies.financial_authoritative.appliesToSensitivity
);

/**
 * The tier of a world, as the contract of the access holds it.
 *
 * The contract is the one the RBAC kernel reads, so the tier of a world is
 * the same one whichever plane answered.
 */
export function sensitivityOfWorld(worldSlug: string): string {
  const policy = RBAC_CONTRACT.policies.find((entry) => entry.worldSlug === worldSlug);
  return policy?.sensitivity ?? 'standard';
}

/**
 * Whether a world is held by the server.
 *
 * The world used to be judged by whether its name was in the list the
 * protocol writes down — and the list holds only some of the worlds that
 * are really held by the server. So a change to a world of a tier the
 * protocol names was merged without anybody seeing it.
 *
 * The list is still honoured, and the tier of the world is honoured too —
 * so a world that is held by the server is held by it whichever way it is
 * named.
 */
export function isAuthoritativeWorld(worldSlug: string | undefined): boolean {
  if (!worldSlug) return false;
  if (PROTECTED_SLUGS.has(worldSlug)) return true;
  return AUTHORITATIVE_TIERS.has(sensitivityOfWorld(worldSlug).toLowerCase());
}

export function resolveSyncConflict(params: {
  worldSlug?: string;
  currentHlc: string;
  currentRev: number;
  incomingHlc: string;
  incomingBaseRev?: number;
}): SyncMergeDecision {
  const isProtected = isAuthoritativeWorld(params.worldSlug);
  if (
    isProtected &&
    typeof params.incomingBaseRev === 'number' &&
    params.incomingBaseRev < params.currentRev
  ) {
    return {
      outcome: 'conflict_review',
      winningHlc: params.currentHlc,
      reason: `Financial/Privileged domain "${params.worldSlug}" rejected stale revision ${params.incomingBaseRev} < ${params.currentRev}; requires server reconciliation.`,
    };
  }

  if (!params.currentHlc || compareHlc(params.incomingHlc, params.currentHlc) >= 0) {
    return {
      outcome: 'applied',
      winningHlc: params.incomingHlc,
      reason: 'Incoming HLC is newer or equal (LWW applied).',
    };
  }

  return {
    outcome: 'ignored_stale',
    winningHlc: params.currentHlc,
    reason: 'Local/server HLC is newer than incoming offline mutation.',
  };
}

/**
 * Whether a cursor of a pull is a cursor.
 *
 * The protocol names two of them: the number of the sequence of the
 * server, and the clock of a change. A cursor that is neither is
 * refused — because a parameter that is not recognized is never ignored
 * in silence.
 */
export function isSyncCursor(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  if (/^\d+$/.test(text)) return true;
  return parseHlc(text) !== null;
}

export {
  CraftOfflineOutbox,
  type QueuedOutboxItem,
  type SyncConflictItem,
} from './offlineOutbox.ts';

