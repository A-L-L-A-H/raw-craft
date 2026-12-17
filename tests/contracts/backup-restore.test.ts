import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { backupWorkspace } from '../../scripts/backup.ts';
import { restoreWorkspace } from '../../scripts/restore.ts';

/**
 * The workspace can be put back.
 *
 * There was no way to take a copy of the workspace and no way to put it
 * back — so a disk that failed took the whole workspace with it, and
 * there was nothing to put back.
 */
test('The workspace can be put back', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-backup-'));
  const databasePath = path.join(dir, 'craft.sqlite');
  const outputDir = path.join(dir, 'backups');

  try {
    // A workspace with something in it.
    const db = new DatabaseSync(databasePath);
    db.exec('CREATE TABLE craft_work_items (id TEXT PRIMARY KEY, title TEXT NOT NULL)');
    db.prepare('INSERT INTO craft_work_items (id, title) VALUES (?, ?)').run(
      'wi-1',
      'The one work of the workspace'
    );
    db.close();

    // The copy is taken.
    const backup = backupWorkspace({ databasePath, outputDir, keep: 14 });
    assert.ok(fs.existsSync(backup.file), 'the copy is there');
    assert.ok(backup.bytes > 0, 'and it is not empty');
    assert.equal(
      backup.digest,
      crypto.createHash('sha256').update(fs.readFileSync(backup.file)).digest('hex'),
      'and the digest beside it is the digest of it'
    );
    assert.ok(
      fs.existsSync(`${backup.file}.sha256`),
      'and the digest is written beside the copy'
    );

    // The workspace is changed.
    const changed = new DatabaseSync(databasePath);
    changed.prepare('DELETE FROM craft_work_items WHERE id = ?').run('wi-1');
    changed.close();

    // And it is put back.
    const restore = restoreWorkspace({ from: backup.file, databasePath, keepTheOldOne: true });
    assert.equal(restore.restored, databasePath, 'the workspace is back');
    assert.ok(
      restore.keptTheOldOne && fs.existsSync(restore.keptTheOldOne),
      'and the copy that was there is kept'
    );

    const after = new DatabaseSync(databasePath, { readOnly: true });
    const rows = after.prepare('SELECT id, title FROM craft_work_items').all();
    after.close();
    assert.equal(rows.length, 1, 'the work of the workspace is back');
    assert.equal(
      (rows[0] as { title: string }).title,
      'The one work of the workspace',
      'and it is the work that was there'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A copy that was damaged is not put back.
 *
 * The digest beside the copy is what says whether the copy is whole — so
 * a copy that was damaged is known before it is needed, not after.
 */
test('A copy that was damaged is not put back', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-backup-damaged-'));
  const databasePath = path.join(dir, 'craft.sqlite');
  const outputDir = path.join(dir, 'backups');

  try {
    const db = new DatabaseSync(databasePath);
    db.exec('CREATE TABLE craft_work_items (id TEXT PRIMARY KEY)');
    db.prepare('INSERT INTO craft_work_items (id) VALUES (?)').run('wi-1');
    db.close();

    const backup = backupWorkspace({ databasePath, outputDir, keep: 14 });

    // The copy is damaged.
    fs.appendFileSync(backup.file, 'a byte that was not there');

    assert.throws(
      () =>
        restoreWorkspace({ from: backup.file, databasePath, keepTheOldOne: true }),
      /not the one that was taken/,
      'the damaged copy is refused'
    );

    // And the workspace is the one that was there.
    const after = new DatabaseSync(databasePath, { readOnly: true });
    const rows = after.prepare('SELECT id FROM craft_work_items').all();
    after.close();
    assert.equal(rows.length, 1, 'the workspace was not touched');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * The copies that are too old are removed.
 *
 * So the folder of the backups does not grow without end — and the copy
 * of today is always there.
 */
test('The copies that are too old are removed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-backup-keep-'));
  const databasePath = path.join(dir, 'craft.sqlite');
  const outputDir = path.join(dir, 'backups');

  try {
    const db = new DatabaseSync(databasePath);
    db.exec('CREATE TABLE craft_work_items (id TEXT PRIMARY KEY)');
    db.close();

    // Three copies, and two of them are kept.
    for (let i = 0; i < 3; i += 1) {
      backupWorkspace({ databasePath, outputDir, keep: 2 });
    }

    const copies = fs
      .readdirSync(outputDir)
      .filter((name) => /^craft-.*\.sqlite$/.test(name));
    assert.equal(copies.length, 2, 'only the copies that are kept are there');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
