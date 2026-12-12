import { SYNC_PROTOCOL_CONTRACT } from '@craft/contracts';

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
  const match = /^(\d{13})#(\d{4})@([a-zA-Z0-9_-]{1,32})$/.exec(raw.trim());
  if (!match) return null;
  return {
    physicalMs: Number(match[1]),
    counter: Number(match[2]),
    deviceId: match[3],
  };
}

export function compareHlc(a: string, b: string): number {
  const pa = parseHlc(a);
  const pb = parseHlc(b);
  if (!pa && !pb) return a.localeCompare(b);
  if (!pa) return -1;
  if (!pb) return 1;
  if (pa.physicalMs !== pb.physicalMs) return pa.physicalMs - pb.physicalMs;
  if (pa.counter !== pb.counter) return pa.counter - pb.counter;
  return pa.deviceId.localeCompare(pb.deviceId);
}

const PROTECTED_SLUGS = new Set<string>(
  SYNC_PROTOCOL_CONTRACT.conflictPolicies.financial_authoritative.protectedWorldSlugs
);

export function resolveSyncConflict(params: {
  worldSlug?: string;
  currentHlc: string;
  currentRev: number;
  incomingHlc: string;
  incomingBaseRev?: number;
}): SyncMergeDecision {
  const isProtected = Boolean(params.worldSlug && PROTECTED_SLUGS.has(params.worldSlug));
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

export {
  CraftOfflineOutbox,
  type QueuedOutboxItem,
  type SyncConflictItem,
} from './offlineOutbox.ts';

