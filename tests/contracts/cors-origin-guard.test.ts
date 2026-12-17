import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const HARDENING = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'httpHardening.ts');

/**
 * A site that is not part of the workspace is not answered.
 *
 * Every origin was allowed when none was named — so a site that was not
 * part of the workspace could ask the server for anything, and it was
 * handed the answer with the credentials of the caller with it.
 */
test('A site that is not part of the workspace is not answered', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const stranger = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { origin: 'https://evil.example.com' },
    });
    assert.equal(
      stranger.headers['access-control-allow-origin'],
      undefined,
      'a site that was not named is not answered'
    );

    // And the machine itself is answered.
    const own = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { origin: 'http://localhost:3000' },
    });
    assert.equal(
      own.headers['access-control-allow-origin'],
      'http://localhost:3000',
      'the workbench of the browser is answered'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The origins that are allowed are the ones that were named.
 *
 * And the machine itself — so a workspace that runs on the machine can
 * be opened without naming anything.
 */
test('The origins that are allowed are the ones that were named', () => {
  const source = fs.readFileSync(HARDENING, 'utf8');

  assert.match(
    source,
    /const allowedOriginList =\s*\n\s*allowedOrigins\.length > 0 \? allowedOrigins : options\.isProduction \? \[\] : localOrigins;/,
    'the origins that were named are the ones that are allowed'
  );
  assert.doesNotMatch(
    source,
    /origin: allowedOrigins\.length > 0 \? allowedOrigins : true/,
    'and every origin is not allowed when none was named'
  );
  assert.match(
    source,
    /cb\(null, allowedOriginList\.includes\(origin\)\)/,
    'and a site that was not named is refused'
  );
});
