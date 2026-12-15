import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CraftOfflineOutbox,
  type QueuedOutboxItem,
  type SyncConflictItem,
} from '@craft/sync-client';
import { craftSdk } from '@craft/sdk';

export function useOfflineOutbox(workspaceId: string) {
  // The outbox belongs to the workspace, so the changes of another
  // workspace are neither listed nor sent by it.
  //
  // The store of the outbox is shared by every workspace of the browser,
  // so the outbox of one workspace listed the changes of another — and
  // flushing it pushed the changes of the other workspace under this
  // workspace's session.
  const outbox = useMemo(
    () => new CraftOfflineOutbox(`web-${workspaceId}`, workspaceId),
    [workspaceId]
  );

  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pending, setPending] = useState<QueuedOutboxItem[]>([]);
  const [conflicts, setConflicts] = useState<SyncConflictItem[]>([]);
  const [flushing, setFlushing] = useState(false);
  const [lastFlushSummary, setLastFlushSummary] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [p, c] = await Promise.all([outbox.listPending(), outbox.listConflicts()]);
    setPending(p);
    setConflicts(c);
  }, [outbox]);

  const flushNow = useCallback(async () => {
    if (flushing) return;
    setFlushing(true);
    try {
      const res = await outbox.flush((mutations) => craftSdk.sync.push(mutations));
      if (res.applied + res.conflicts + res.ignored > 0) {
        setLastFlushSummary(
          `Synced ${res.applied} change(s)${res.conflicts > 0 ? `, ${res.conflicts} conflict(s) flagged` : ''}`
        );
      }
      await refresh();
    } catch (err) {
      setLastFlushSummary(err instanceof Error ? err.message : 'Sync flush deferred');
    } finally {
      setFlushing(false);
    }
  }, [flushing, outbox, refresh]);

  const enqueueOfflineMutation = useCallback(
    async (input: {
      model: string;
      recordId: string;
      op: 'upsert' | 'delete';
      values?: Record<string, unknown>;
      baseRev?: number;
    }) => {
      const mut = outbox.createMutation({
        ...input,
        workspaceId,
      });
      await outbox.enqueue(mut);
      await refresh();
    },
    [outbox, workspaceId, refresh]
  );

  const dismissConflict = useCallback(
    async (conflictId: string) => {
      await outbox.dismissConflict(conflictId);
      await refresh();
    },
    [outbox, refresh]
  );

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setOnline(true);
      void flushNow();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refresh, flushNow]);

  return {
    online,
    pending,
    conflicts,
    flushing,
    lastFlushSummary,
    enqueueOfflineMutation,
    flushNow,
    dismissConflict,
    refresh,
  };
}
