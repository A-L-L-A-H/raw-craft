import { compareHlc, HybridLogicalClock, type SyncMutation } from './index.ts';

export interface QueuedOutboxItem {
  mutation: SyncMutation;
  enqueuedAt: string;
  attempts: number;
  lastError?: string;
}

export interface SyncConflictItem {
  id: string;
  mutation: SyncMutation;
  winningHlc?: string;
  reason: string;
  detectedAt: string;
}

const DB_NAME = 'craft_local_first_outbox_v1';
const OUTBOX_STORE = 'outbox';
const CONFLICT_STORE = 'conflicts';

/**
 * How many changes are sent in one push.
 *
 * The body of a request is bounded — so a push that carries more than
 * the bound is refused whole, and nothing of it is written.
 *
 * So the changes are sent in batches — and the batch is small enough
 * that the body of it fits under the bound of the server, with room to
 * spare.
 */
const MAX_PUSH_BATCH_SIZE = 500;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'mutation.mutationId' });
      }
      if (!db.objectStoreNames.contains(CONFLICT_STORE)) {
        db.createObjectStore(CONFLICT_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB outbox'));
  });
}

/**
 * Local-First Offline Mutation Outbox backed by IndexedDB in browser environments
 * (with automatic in-memory fallback in SSR / Node.js tests).
 */
export class CraftOfflineOutbox {
  private readonly hlc: HybridLogicalClock;
  private memoryOutbox = new Map<string, QueuedOutboxItem>();
  private memoryConflicts = new Map<string, SyncConflictItem>();

  /**
   * The workspace the outbox belongs to.
   *
   * The store of the outbox is shared by every workspace of the browser,
   * so the outbox of one workspace listed the changes of another — and
   * flushing it pushed the changes of the other workspace under this
   * workspace's session.
   *
   * The changes of a workspace are the changes of that workspace, so the
   * outbox only holds and sends the changes of the workspace it belongs
   * to.
   */
  private readonly workspaceId: string | undefined;

  constructor(deviceId = 'web-client', workspaceId?: string) {
    this.hlc = new HybridLogicalClock(deviceId);
    this.workspaceId = workspaceId?.trim() || undefined;
  }

  createMutation(input: {
    model: string;
    recordId: string;
    workspaceId: string;
    op: 'upsert' | 'delete';
    values?: Record<string, unknown>;
    baseRev?: number;
  }): SyncMutation {
    const hlc = this.hlc.tick();
    return {
      mutationId: `mut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      model: input.model,
      recordId: input.recordId,
      workspaceId: input.workspaceId,
      op: input.op,
      values: input.values,
      hlc,
      deviceId: this.hlc.deviceId,
      baseRev: input.baseRev,
    };
  }

  async enqueue(mutation: SyncMutation): Promise<QueuedOutboxItem> {
    const item: QueuedOutboxItem = {
      mutation,
      enqueuedAt: new Date().toISOString(),
      attempts: 0,
    };

    // The outbox is bounded — so a device that was offline long enough
    // does not fill the storage of the browser for ever.
    //
    // The check is BEFORE the branch of the storage — the browser
    // without the storage of the database keeps the changes in the
    // memory of the page, and that memory is bounded by nothing at all.
    if (!(await this.hasRoom())) {
      throw new Error(
        `The outbox holds ${CraftOfflineOutbox.MAX_QUEUED_CHANGES} changes, and it cannot hold more. The change "${mutation.mutationId}" was not queued.`
      );
    }

    if (!hasIndexedDb()) {
      this.memoryOutbox.set(mutation.mutationId, item);
      return item;
    }

    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      tx.objectStore(OUTBOX_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to enqueue outbox mutation'));
    });
    return item;
  }

  /**
   * The most changes the outbox holds.
   *
   * The outbox is where the changes wait for the server — so it cannot
   * grow for ever: a device that was offline for a week would hold every
   * change of the week in the storage of the browser, and the browser
   * would refuse to give it any more.
   *
   * A change that does not fit is refused — and it is refused out loud,
   * so the person is told that the queue is full rather than finding out
   * later that a change was lost.
   */
  private static readonly MAX_QUEUED_CHANGES = 10_000;

  /**
   * Whether the outbox has room for one more change.
   *
   * The changes that are waiting are counted — and the ones of other
   * workspaces are not, because the outbox of a workspace holds only the
   * changes of that workspace.
   */
  private async hasRoom(): Promise<boolean> {
    const waiting = await this.listPending();
    return waiting.length < CraftOfflineOutbox.MAX_QUEUED_CHANGES;
  }
  /**
   * The changes that are waiting to be sent.
   *
   * Only the changes of the workspace the outbox belongs to, so a flush
   * never pushes the changes of another workspace.
   */
  async listPending(): Promise<QueuedOutboxItem[]> {
    const ofThisWorkspace = (items: QueuedOutboxItem[]) =>
      items
        .filter(
          (item) =>
            this.workspaceId === undefined ||
            item.mutation.workspaceId === this.workspaceId
        )
        .sort((a, b) => compareHlc(a.mutation.hlc, b.mutation.hlc));

    if (!hasIndexedDb()) {
      return ofThisWorkspace([...this.memoryOutbox.values()]);
    }

    const db = await openOutboxDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly');
      const req = tx.objectStore(OUTBOX_STORE).getAll();
      req.onsuccess = () => {
        resolve(ofThisWorkspace(req.result as QueuedOutboxItem[]));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to list outbox'));
    });
  }

  async removePending(mutationId: string): Promise<void> {
    if (!hasIndexedDb()) {
      this.memoryOutbox.delete(mutationId);
      return;
    }
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      tx.objectStore(OUTBOX_STORE).delete(mutationId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to remove pending item'));
    });
  }

  async recordConflict(conflict: SyncConflictItem): Promise<void> {
    if (!hasIndexedDb()) {
      this.memoryConflicts.set(conflict.id, conflict);
      return;
    }
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CONFLICT_STORE, 'readwrite');
      tx.objectStore(CONFLICT_STORE).put(conflict);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to record conflict'));
    });
  }

  async listConflicts(): Promise<SyncConflictItem[]> {
    if (!hasIndexedDb()) {
      return [...this.memoryConflicts.values()];
    }
    const db = await openOutboxDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CONFLICT_STORE, 'readonly');
      const req = tx.objectStore(CONFLICT_STORE).getAll();
      req.onsuccess = () => resolve(req.result as SyncConflictItem[]);
      req.onerror = () => reject(req.error ?? new Error('Failed to list conflicts'));
    });
  }

  async dismissConflict(conflictId: string): Promise<void> {
    if (!hasIndexedDb()) {
      this.memoryConflicts.delete(conflictId);
      return;
    }
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CONFLICT_STORE, 'readwrite');
      tx.objectStore(CONFLICT_STORE).delete(conflictId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to dismiss conflict'));
    });
  }

  /**
   * Sends the pending mutations and keeps the ones the server refused.
   *
   * A mutation that the server refused to write is kept, so it is sent
   * again — and the refusal is recorded as a conflict, so the person can
   * see it. It used to be removed from the outbox whatever the answer
   * was, so a change the server would not write was lost with no error
   * and no conflict to show for it.
   *
   * The changes are sent in batches — and the batch is bounded.
   *
   * They used to be sent in one — so a device that was offline long
   * enough to gather twelve thousand changes sent them all at once, and
   * the server refused the whole of them because the body was too large.
   * And the next attempt sent the same twelve thousand again — and was
   * refused again. So the changes waited for ever, and nothing was ever
   * written, and no error reached the person.
   */
  async flush(
    pushFn: (mutations: SyncMutation[]) => Promise<{
      cursorHlc: string;
      results: Array<{
        mutationId: string;
        outcome: 'applied' | 'ignored_stale' | 'conflict_review' | 'rejected';
        winningHlc?: string;
        reason?: string;
      }>;
    }>,
    options: { batchSize?: number } = {}
  ): Promise<{ applied: number; conflicts: number; ignored: number }> {
    const pending = await this.listPending();
    if (pending.length === 0) {
      return { applied: 0, conflicts: 0, ignored: 0 };
    }

    const batchSize = Math.max(1, Math.floor(options.batchSize ?? MAX_PUSH_BATCH_SIZE));
    let applied = 0;
    let conflicts = 0;
    let ignored = 0;

    // The changes are sent in batches — and each batch is answered on
    // its own, so a batch that is refused does not hold back the ones
    // after it.
    for (let start = 0; start < pending.length; start += batchSize) {
      const batch = pending.slice(start, start + batchSize);
      const mutations = batch.map((p) => p.mutation);
      const resp = await pushFn(mutations);

      const byId = new Map(mutations.map((m) => [m.mutationId, m]));
      for (const res of resp.results) {
        if (res.outcome === 'applied') {
          await this.removePending(res.mutationId);
          applied += 1;
        } else if (res.outcome === 'ignored_stale') {
          // The server holds a newer value, so this one is of no use any
          // more — it is dropped, and the refusal is not a conflict.
          await this.removePending(res.mutationId);
          ignored += 1;
        } else if (res.outcome === 'conflict_review') {
          // The server wants the change looked at by a person. It is
          // recorded as a conflict FIRST and taken out of the queue only
          // after the conflict was written down.
          //
          // It used to be taken out of the queue first — so a store of
          // conflicts that could not be written lost the change: it was
          // in no queue and in no list of conflicts, and it was never
          // sent again. So the change was lost with no error and nothing
          // to show for it.
          conflicts += 1;
          const orig = byId.get(res.mutationId);
          if (orig) {
            await this.recordConflict({
              id: `cfl_${res.mutationId}`,
              mutation: orig,
              winningHlc: res.winningHlc,
              reason: res.reason ?? 'Server authoritative revision conflict requires review.',
              detectedAt: new Date().toISOString(),
            });
          }
          await this.removePending(res.mutationId);
        } else {
          // The server refused to write the change. It stays in the queue,
          // so it is sent again and it is not lost — and it is recorded as
          // a conflict, so the person can see what happened to it.
          //
          // It used to be taken out of the queue whatever the answer was,
          // so a change the server would not write was lost with no error
          // and no conflict to show for it.
          conflicts += 1;
          const orig = byId.get(res.mutationId);
          if (orig) {
            await this.recordConflict({
              id: `cfl_${res.mutationId}`,
              mutation: orig,
              winningHlc: res.winningHlc,
              reason: res.reason ?? 'The server refused to write this change.',
              detectedAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    return { applied, conflicts, ignored };
  }
}
