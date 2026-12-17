/**
 * The migrations of the workspace, run in a process of its own.
 *
 * The gate of the race runs several of these at the same time — all of
 * them opening the same workspace file — because that is what the core
 * server and the data plane do when the compose file brings the
 * workspace up.
 */
import { DatabaseSync } from 'node:sqlite';
import { migrateSchema } from '../../../apps/api/src/dbMigrations.ts';

const databasePath = process.argv[2];
if (!databasePath) {
  process.stderr.write('the address of the workspace is needed\n');
  process.exit(2);
}

const db = new DatabaseSync(databasePath);
try {
  db.exec('PRAGMA busy_timeout = 10000;');
  migrateSchema(db);
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
} finally {
  db.close();
}
