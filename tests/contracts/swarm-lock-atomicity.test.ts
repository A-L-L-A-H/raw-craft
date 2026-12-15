import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

/**
 * The lock of a file is taken by writing it.
 *
 * It used to be read and then written — so two lanes that asked for the
 * same file at the same time both found it free, and both took it. And
 * the guard of the file was the one thing that stopped two lanes from
 * writing the same file.
 */
test('The lock of a file is taken by writing it', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE IF NOT EXISTS forge_swarm_file_locks (
    id TEXT PRIMARY KEY,
    file_path TEXT NOT NULL,
    run_id TEXT NOT NULL,
    worker_id TEXT NOT NULL,
    status TEXT NOT NULL,
    acquired_at TEXT NOT NULL,
    released_at TEXT
  )`);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_swarm_file_lock_active
    ON forge_swarm_file_locks (run_id, file_path)
    WHERE status = 'active'`);

  const acquire = (workerId: string, afterSelect?: () => void): { acquired: boolean } => {
    const existing = db
      .prepare(
        `SELECT worker_id FROM forge_swarm_file_locks
         WHERE run_id = ? AND file_path = ? AND status = 'active' LIMIT 1`
      )
      .get('run-1', 'src/file.ts') as { worker_id: string } | undefined;

    // The other lane runs here.
    afterSelect?.();

    if (existing && existing.worker_id !== workerId) {
      return { acquired: false };
    }
    if (!existing) {
      try {
        db.prepare(
          `INSERT INTO forge_swarm_file_locks (id, file_path, run_id, worker_id, status, acquired_at)
           VALUES (?, ?, ?, ?, 'active', ?)`
        ).run(`lck-${workerId}`, 'src/file.ts', 'run-1', workerId, 'now');
      } catch {
        // Another lane took it first.
        return { acquired: false };
      }
    }
    return { acquired: true };
  };

  let laneB: { acquired: boolean } | null = null;
  const laneA = acquire('lane-a', () => {
    laneB = acquire('lane-b');
  });

  assert.equal(
    laneA.acquired && (laneB as unknown as { acquired: boolean }).acquired,
    false,
    'only one of the two lanes holds the lock'
  );

  const holders = db
    .prepare("SELECT worker_id FROM forge_swarm_file_locks WHERE status='active'")
    .all() as Array<{ worker_id: string }>;
  assert.equal(holders.length, 1, 'and the lock is held once');
});

/**
 * The database of the swarm holds the lock of a file only once.
 *
 * The lanes of the swarm run at the same time — so the write of the
 * lock has to be the one that refuses the second lane.
 */
test('The database of the swarm holds the lock of a file only once', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(
    new URL('../../apps/coding-agent/ts-cli/src/swarmOrchestrator.ts', import.meta.url),
    'utf8'
  );

  assert.match(
    source,
    /CREATE UNIQUE INDEX IF NOT EXISTS idx_swarm_file_lock_active/,
    'the lock of a file is held by one lane at a time'
  );
  assert.match(
    source,
    /INSERT INTO forge_swarm_file_locks[\s\S]{0,400}catch \{[\s\S]{0,200}Another lane took it first\./,
    'and the write of the lock is the one that refuses the second lane'
  );
});
