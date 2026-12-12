import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw, Wifi, X } from 'lucide-react';
import type { QueuedOutboxItem, SyncConflictItem } from '@craft/sync-client';

interface SyncConflictDrawerProps {
  open: boolean;
  online: boolean;
  realtimeConnected: boolean;
  pending: QueuedOutboxItem[];
  conflicts: SyncConflictItem[];
  flushing: boolean;
  lastFlushSummary: string | null;
  onClose: () => void;
  onFlushNow: () => void;
  onDismissConflict: (id: string) => void;
}

export function SyncConflictDrawer({
  open,
  online,
  realtimeConnected,
  pending,
  conflicts,
  flushing,
  lastFlushSummary,
  onClose,
  onFlushNow,
  onDismissConflict,
}: SyncConflictDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/50 backdrop-blur-[1px]">
      <aside className="w-full max-w-lg h-full bg-warm text-ink border-l-2 border-ink flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink/15">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Local-First Sync &amp; Conflict Queue
            </h2>
            <p className="text-xs text-steel font-mono mt-0.5">
              {online ? 'Network online' : 'Offline mode'} · {realtimeConnected ? 'SSE live' : 'SSE reconnecting'} · {pending.length} queued
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync drawer"
            className="p-2 border border-ink/25 hover:border-ink text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-ink/10 flex items-center justify-between gap-3 bg-bone/60">
          <div className="flex items-center gap-2 text-xs font-mono text-ink">
            {online ? <Wifi className="w-4 h-4 text-status-pass" /> : <CloudOff className="w-4 h-4 text-status-warn" />}
            <span>{lastFlushSummary ?? 'IndexedDB HLC Outbox ready'}</span>
          </div>
          <button
            type="button"
            disabled={flushing || pending.length === 0 || !online}
            onClick={onFlushNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-ink text-warm hover:bg-signal disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${flushing ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <section className="space-y-2.5">
            <h3 className="text-xs font-mono font-semibold text-steel uppercase tracking-wider">
              Pending Offline Mutations ({pending.length})
            </h3>
            {pending.length === 0 ? (
              <div className="p-4 border border-ink/15 bg-bone/40 text-xs text-steel flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-status-pass shrink-0" />
                All local changes are synchronized with SQLite.
              </div>
            ) : (
              <div className="space-y-2">
                {pending.map((item) => (
                  <div
                    key={item.mutation.mutationId}
                    className="p-3 border border-ink/20 bg-warm space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold text-ink">
                        {item.mutation.op.toUpperCase()} {item.mutation.model}
                      </span>
                      <span className="text-steel">{item.mutation.recordId}</span>
                    </div>
                    <div className="font-mono text-[11px] text-steel truncate">
                      HLC {item.mutation.hlc}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-mono font-semibold text-steel uppercase tracking-wider">
              Protected Domain Conflicts ({conflicts.length})
            </h3>
            {conflicts.length === 0 ? (
              <div className="p-4 border border-ink/15 bg-bone/40 text-xs text-steel">
                No revision conflicts detected. Financial and privileged domains verify base revision before applying offline edits.
              </div>
            ) : (
              <div className="space-y-3">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="p-3.5 border border-status-warn bg-warm space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-ink">
                        <AlertTriangle className="w-4 h-4 text-status-warn shrink-0" />
                        <span>
                          {conflict.mutation.model} · {conflict.mutation.recordId}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDismissConflict(conflict.id)}
                        className="px-2 py-1 text-[11px] font-medium border border-ink/25 hover:border-ink text-ink cursor-pointer"
                      >
                        Keep Server Version
                      </button>
                    </div>
                    <p className="text-steel leading-relaxed">{conflict.reason}</p>
                    <div className="font-mono text-[11px] text-steel">
                      Local HLC: {conflict.mutation.hlc}
                      {conflict.winningHlc ? ` / Server HLC: ${conflict.winningHlc}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
