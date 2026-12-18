import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { backupWorkspace } from '../../scripts/backup.ts';
import { restoreWorkspace } from '../../scripts/restore.ts';

/**
 * A restore puts back the workspace it was told to.
 *
 * The path of the workspace was parsed and thrown away — so the restore
 * always went to the workspace of the working directory, whatever the
 * caller asked for. So a restore of a copy of another workspace put it
 * back into this one, and the workspace that was meant to be restored
 * was left as it was.
 */
test('A restore puts back the workspace it was told to', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-restore-db-'));
  const first = path.join(dir, 'first.sqlite');
  const second = path.join(dir, 'second.sqlite');

  try {
    for (const [target, title] of [
      [first, 'The first workspace'],
      [second, 'The second workspace'],
    ] as const) {
      const db = new DatabaseSync(target);
      db.exec('CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT)');
      db.prepare('INSERT INTO notes VALUES (?, ?)').run('n-1', title);
      db.close();
    }

    // The copy of the second workspace.
    const backup = backupWorkspace({ databasePath: second, outputDir: path.join(dir, 'backups'), keep: 5 });

    // The second workspace is changed.
    const changed = new DatabaseSync(second);
    changed.exec('DELETE FROM notes');
    changed.close();

    // And it is put back — into the SECOND workspace, because that is
    // what the caller named.
    const result = restoreWorkspace({
      from: backup.file,
      databasePath: second,
      keepTheOldOne: true,
    });

    assert.equal(result.restored, second, 'the copy went back where it was told to go');

    const after = new DatabaseSync(second, { readOnly: true });
    const rows = after.prepare('SELECT title FROM notes').all() as Array<{ title: string }>;
    after.close();
    assert.equal(rows.length, 1, 'the record is there');
    assert.equal(rows[0].title, 'The second workspace', 'and it is the right one');

    // And the first workspace was not touched by it.
    const untouched = new DatabaseSync(first, { readOnly: true });
    const firstRows = untouched.prepare('SELECT title FROM notes').all() as Array<{
      title: string;
    }>;
    untouched.close();
    assert.equal(firstRows[0]?.title, 'The first workspace', 'the other workspace is as it was');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A copy is taken of the workspace the caller named.
 *
 * The flag `--db` was set on the FOLDER the copy is written to — so
 * the copy was taken of the workspace of the working directory, and it
 * was written into the path of the workspace itself. So a backup of
 * another workspace copied the wrong one, and the copy was written
 * where the workspace lives.
 */
test('A copy is taken of the workspace the caller named', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-backup-db-'));
  const wanted = path.join(dir, 'wanted.sqlite');
  const other = path.join(dir, 'other.sqlite');
  const outputDir = path.join(dir, 'backups');

  try {
    for (const [target, title] of [
      [wanted, 'The workspace that was asked for'],
      [other, 'The other workspace'],
    ] as const) {
      const db = new DatabaseSync(target);
      db.exec('CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT)');
      db.prepare('INSERT INTO notes VALUES (?, ?)').run('n-1', title);
      db.close();
    }

    // The command line itself — because that is where the flag was
    // read wrongly.
    //
    // The order of the flags matters: the flag that names the folder
    // comes first, so the flag that names the workspace comes after it.
    // The one that was read wrongly set the FOLDER of the copies, so it
    // wrote the copy into the path of the workspace itself — and the
    // copy was of the workspace of the working directory.
    const out = execFileSync(
      'npx',
      ['tsx', 'scripts/backup.ts', '--out', outputDir, '--db', wanted, '--keep', '5'],
      { encoding: 'utf8', cwd: process.cwd() }
    );

    const file = /at (.+)$/m.exec(out)?.[1]?.trim();
    assert.ok(file, `the command line said where the copy is: ${out}`);
    assert.ok(fs.existsSync(file), 'the copy is where the caller said the copies go');
    assert.equal(
      path.dirname(file),
      outputDir,
      'and not in the path of the workspace itself'
    );

    const copy = new DatabaseSync(file, { readOnly: true });
    const rows = copy.prepare('SELECT title FROM notes').all() as Array<{ title: string }>;
    copy.close();
    assert.equal(
      rows[0]?.title,
      'The workspace that was asked for',
      'the copy holds the workspace that was named — not the other one'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A restore leaves no journal of the old workspace behind.
 *
 * The journal was left behind — and SQLite replays that journal onto
 * the file that is there now. So the pages of the OLD workspace were
 * written into the copy that was just put back, and the workspace was
 * corrupt: the integrity check of it failed, and the Rust core server
 * refused to open it.
 *
 * So the journal and the shared memory of the old workspace have to go
 * before the copy is put in place.
 *
 * The journal is left behind by a writer that died — which is how a
 * workspace of a server that was killed looks. A writer that closes
 * its connection writes the journal back into the workspace and
 * removes it, so the case has to be made with a writer that is killed.
 */
test('A restore leaves no journal of the old workspace behind', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-restore-wal-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    // A writer that writes and then dies — so the journal of it is left
    // on the disk with the changes that were never written back.
    const writer = await startWriter(databasePath, 'seed');
    const walPath = `${databasePath}-wal`;
    assert.ok(
      fs.existsSync(walPath),
      'the workspace has a journal of its own — so the case is the real one'
    );
    await killWriter(writer);

    // The journal is still there — the writer died with it on the disk.
    assert.ok(
      fs.existsSync(walPath),
      'the journal of the dead writer is still on the disk — so the case is the real one'
    );

    // The copy is taken of the workspace as it was.
    const backup = backupWorkspace({
      databasePath,
      outputDir: path.join(dir, 'backups'),
      keep: 5,
    });

    // The workspace is changed by another writer that dies as well — so
    // the journal holds changes that were never written back.
    const second = await startWriter(databasePath, 'empty');
    await killWriter(second);

    // And the copy is put back.
    restoreWorkspace({ from: backup.file, databasePath, keepTheOldOne: true });

    assert.equal(
      fs.existsSync(walPath),
      false,
      'the journal of the old workspace is gone — so SQLite cannot replay it onto the copy'
    );
    assert.equal(
      fs.existsSync(`${databasePath}-shm`),
      false,
      'and so is the shared memory of it'
    );

    // And the workspace is whole.
    const after = new DatabaseSync(databasePath, { readOnly: true });
    const integrity = after.prepare('PRAGMA integrity_check').all() as Array<{
      integrity_check: string;
    }>;
    const rows = after.prepare('SELECT COUNT(*) AS c FROM notes').all() as Array<{ c: number }>;
    after.close();

    assert.equal(
      integrity[0]?.integrity_check,
      'ok',
      'the workspace is whole — the journal of the old one did not corrupt it'
    );
    assert.equal(rows[0]?.c, 200, 'and it holds the records of the copy');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

interface Writer {
  child: ReturnType<typeof spawn>;
  ready: Promise<void>;
}

/**
 * Starts a writer of the workspace that stays alive — so the journal of
 * it is on the disk, and the changes of it are never written back.
 */
async function startWriter(databasePath: string, mode: 'seed' | 'empty'): Promise<Writer> {
  const script = path.join(path.dirname(databasePath), `writer-${mode}-${Date.now()}.mjs`);
  fs.writeFileSync(
    script,
    `import { DatabaseSync } from 'node:sqlite';\n` +
      `const db = new DatabaseSync(process.argv[2]);\n` +
      `db.exec('PRAGMA journal_mode = WAL');\n` +
      `db.exec('PRAGMA wal_autocheckpoint = 0');\n` +
      (mode === 'seed'
        ? `db.exec('CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT)');\n` +
          `for (let i = 0; i < 200; i += 1) { db.prepare('INSERT INTO notes VALUES (?, ?)').run('n-' + i, 'Note ' + i); }\n`
        : `db.prepare('DELETE FROM notes').run();\n`) +
      `process.stdout.write('ready\\n');\n` +
      `setInterval(() => {}, 1000);\n`,
    'utf8'
  );

  const child = spawn('node', [script, databasePath], { stdio: ['ignore', 'pipe', 'inherit'] });
  const ready = new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer) => {
      if (chunk.toString('utf8').includes('ready')) resolve();
    });
    child.on('error', reject);
    setTimeout(() => reject(new Error('the writer did not start')), 15_000);
  });

  await ready;
  return { child, ready };
}

/**
 * Kills the writer the way a server that was killed dies — so the
 * journal of it is left behind.
 */
function killWriter(writer: Writer): Promise<void> {
  return new Promise((resolve) => {
    writer.child.once('exit', () => resolve());
    writer.child.kill('SIGKILL');
  });
}
