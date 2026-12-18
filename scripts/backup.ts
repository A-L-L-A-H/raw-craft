/**
 * The backup of the workspace.
 *
 * The workspace is one SQLite file, and there was no way to take a copy
 * of it — so a disk that failed took the whole workspace with it, and
 * there was nothing to put back.
 *
 * The copy is made with `VACUUM INTO`, which writes a whole new file
 * that is the same database — so it is safe while the server is running,
 * and the file it writes holds no page that the server was in the
 * middle of changing.
 *
 * The digest of the copy is written beside it — so a copy that was
 * damaged is known before it is needed, not after.
 *
 *   npx tsx scripts/backup.ts                 — ke data/backups/
 *   npx tsx scripts/backup.ts --out /path     — ke tempat lain
 *   npx tsx scripts/backup.ts --keep 14        — berapa yang disimpan
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

interface BackupOptions {
  databasePath: string;
  outputDir: string;
  keep: number;
}

function parseArgs(argv: string[]): BackupOptions {
  let databasePath =
    process.env.CRAFT_DB_PATH ?? path.resolve(process.cwd(), 'data', 'craft.sqlite');
  let outputDir = path.resolve(process.cwd(), 'data', 'backups');
  let keep = 14;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const value = argv[i + 1];
      if (!value) throw new Error('--out needs the folder the copy is written to.');
      outputDir = path.resolve(value);
      i += 1;
    } else if (arg === '--keep') {
      const value = Number(argv[i + 1]);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error('--keep needs how many copies are kept — a whole number above zero.');
      }
      keep = value;
      i += 1;
    } else if (arg === '--db') {
      // The workspace that is copied.
      //
      // It was set on the FOLDER the copy is written to — so the copy
      // was taken of the workspace of the working directory, whatever
      // the caller asked for, and the copy was written into the path
      // of the workspace itself.
      const value = argv[i + 1];
      if (!value) throw new Error('--db needs the path of the database.');
      databasePath = path.resolve(value);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'The backup of the workspace.\n\n' +
          '  --out <folder>   the folder the copy is written to (default data/backups)\n' +
          '  --keep <number>  how many copies are kept (default 14)\n' +
          '  --db <path>      the database that is copied (default data/craft.sqlite)\n'
      );
      process.exit(0);
    }
  }

  return { databasePath: path.resolve(databasePath), outputDir, keep };
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export interface BackupResult {
  file: string;
  digest: string;
  bytes: number;
  removed: string[];
}

/**
 * Takes the copy of the workspace.
 *
 * It is exported so the gate of it can take a copy of a workspace of
 * its own — and put it back, and see that the workspace is the same.
 */
export function backupWorkspace(options: BackupOptions): BackupResult {
  if (!fs.existsSync(options.databasePath)) {
    throw new Error(
      `There is no workspace at ${options.databasePath} — so there is nothing to copy.`
    );
  }

  fs.mkdirSync(options.outputDir, { recursive: true });

  const file = path.join(options.outputDir, `craft-${stamp()}.sqlite`);
  const digestFile = `${file}.sha256`;

  // The copy is made by the database itself — so it is whole, and it is
  // safe while the server is running.
  const db = new DatabaseSync(options.databasePath, { readOnly: true });
  try {
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }

  const bytes = fs.statSync(file).size;
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  fs.writeFileSync(
    digestFile,
    `${digest}  ${path.basename(file)}\n`,
    'utf8'
  );

  // The copies that are older than the ones that are kept are removed.
  const removed = pruneBackups(options.outputDir, options.keep);

  return { file, digest, bytes, removed };
}

function pruneBackups(outputDir: string, keep: number): string[] {
  const copies = fs
    .readdirSync(outputDir)
    .filter((name) => /^craft-.*\.sqlite$/.test(name))
    .sort();
  const removed: string[] = [];
  for (const name of copies.slice(0, Math.max(0, copies.length - keep))) {
    const full = path.join(outputDir, name);
    fs.rmSync(full, { force: true });
    fs.rmSync(`${full}.sha256`, { force: true });
    removed.push(name);
  }
  return removed;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const result = backupWorkspace(options);
  process.stdout.write(
    `The copy of the workspace is at ${result.file}\n` +
      `  ${result.bytes} bytes\n` +
      `  sha256 ${result.digest}\n`
  );
  for (const removed of result.removed) {
    process.stdout.write(`  the copy that was too old is gone: ${removed}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
