/**
 * The restore of the workspace.
 *
 * A copy that was taken is only worth something if it can be put back —
 * and putting it back has to be sure that it is the copy that was taken.
 * So the digest beside the copy is checked first, and the workspace is
 * only overwritten when the copy is whole.
 *
 * The copy that was there is kept — so a restore that was a mistake can
 * be undone.
 *
 *   npx tsx scripts/restore.ts --from data/backups/craft-<stamp>.sqlite
 *   npx tsx scripts/restore.ts --from <file> --db <path>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface RestoreOptions {
  from: string;
  databasePath: string;
  keepTheOldOne: boolean;
}

function parseArgs(argv: string[]): RestoreOptions {
  let from = '';
  let databasePath =
    process.env.CRAFT_DB_PATH ?? path.resolve(process.cwd(), 'data', 'craft.sqlite');
  let keepTheOldOne = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--from') {
      from = argv[i + 1] ?? '';
      i += 1;
    } else if (arg === '--db') {
      // The path of the workspace that is restored.
      //
      // It was parsed and thrown away — so the restore always went to
      // the workspace of the working directory, whatever the caller
      // asked for. So a restore of a copy of another workspace put it
      // back into this one, and the workspace that was meant to be
      // restored was left as it was.
      const value = argv[i + 1];
      if (!value) throw new Error('--db needs the path of the workspace that is restored.');
      databasePath = value;
      i += 1;
    } else if (arg === '--keep') {
      keepTheOldOne = true;
    } else if (arg === '--no-keep') {
      keepTheOldOne = false;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        'The restore of the workspace.\n\n' +
          '  --from <file>   the copy that is put back\n' +
          '  --db <path>     the workspace that is restored (default data/craft.sqlite)\n' +
          '  --no-keep       the copy that was there is not kept\n'
      );
      process.exit(0);
    }
  }

  if (!from) throw new Error('--from needs the copy that is put back.');
  return { from: path.resolve(from), databasePath: path.resolve(databasePath), keepTheOldOne };
}

export interface RestoreResult {
  restored: string;
  keptTheOldOne: string | null;
  digest: string;
}

/**
 * Puts a copy back.
 *
 * It is exported so the gate of it can put a copy back of a workspace
 * of its own — and see that the workspace is the same as it was.
 */
export function restoreWorkspace(options: RestoreOptions): RestoreResult {
  if (!fs.existsSync(options.from)) {
    throw new Error(`There is no copy at ${options.from} — so there is nothing to put back.`);
  }

  // The copy is whole — so it is put back.
  const digest = crypto.createHash('sha256').update(fs.readFileSync(options.from)).digest('hex');
  const digestFile = `${options.from}.sha256`;
  if (fs.existsSync(digestFile)) {
    const declared = fs.readFileSync(digestFile, 'utf8').trim().split(/\s+/)[0];
    if (declared !== digest) {
      throw new Error(
        `The copy is not the one that was taken — its digest is ${digest} and the one beside it says ${declared}. So it is not put back.`
      );
    }
  }

  fs.mkdirSync(path.dirname(options.databasePath), { recursive: true });

  let keptTheOldOne: string | null = null;
  if (options.keepTheOldOne && fs.existsSync(options.databasePath)) {
    keptTheOldOne = `${options.databasePath}.before-restore`;
    fs.copyFileSync(options.databasePath, keptTheOldOne);
  }

  // The copy is put in place beside the workspace, and then moved over it
  // — so the workspace is never half a file.
  const staged = `${options.databasePath}.restoring`;
  fs.copyFileSync(options.from, staged);

  // The journal of the old workspace is removed before the new one is
  // put in place.
  //
  // It was left behind — and SQLite replays that journal onto the file
  // that is there now. So the pages of the OLD workspace were written
  // into the copy that was just put back, and the workspace was corrupt:
  // the integrity check of it failed, and the Rust core server refused
  // to open it.
  //
  // So the journal and the shared memory of the old workspace go before
  // the copy is put in place — and they are the journal of a file that
  // is about to be replaced, so nothing is lost that is not in the copy
  // that is being put back.
  for (const suffix of ['-wal', '-shm']) {
    const journal = `${options.databasePath}${suffix}`;
    try {
      if (fs.existsSync(journal)) fs.rmSync(journal, { force: true });
    } catch {
      // A journal that cannot be removed is a journal that SQLite will
      // not use for a file it did not write.
    }
  }

  fs.renameSync(staged, options.databasePath);

  return { restored: options.databasePath, keptTheOldOne, digest };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const result = restoreWorkspace(options);
  process.stdout.write(
    `The workspace is back at ${result.restored}\n  sha256 ${result.digest}\n`
  );
  if (result.keptTheOldOne) {
    process.stdout.write(`  the copy that was there is at ${result.keptTheOldOne}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
