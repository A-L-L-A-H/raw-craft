import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const HOST = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'wasmRuntimeHost.ts');
const ROUTES = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'marketplaceRoutes.ts');

/**
 * A module may not grant itself the right to change the workspace.
 *
 * The capabilities of a module were read out of the module itself, so an
 * uploader granted itself the right to write the workspace and to publish
 * on the bus — by declaring that it had them.
 */
test('The right of a module is given by the server, not by the module', () => {
  const source = fs.readFileSync(HOST, 'utf8');

  assert.match(
    source,
    /grantedCapabilities\(/,
    'the host decides what a module may do'
  );
  assert.match(
    source,
    /if \(trusted\) return declaredCapabilities;\s*return 0;/,
    'a module that is not trusted starts with nothing'
  );
});

/**
 * The answer of a call says what the server gave, not what the module claims.
 *
 * The answer used to carry the right the module claimed for itself — so
 * a module that was uploaded said it had the right to write the
 * workspace and to publish on the bus, while the bundle of the same
 * module said it had none. So the two answers of the server disagreed,
 * and the one of the call was the one that lied.
 */
test('The answer of a call says what the server gave', () => {
  const routes = fs.readFileSync(ROUTES, 'utf8');

  assert.match(
    routes,
    /capabilities: mod\.capabilities,/,
    'the answer of the call carries the right the server gave'
  );
  assert.match(
    routes,
    /declaredCapabilities: mod\.declaredCapabilities,/,
    'and the claim of the module is shown as a claim, under a name of its own'
  );
  assert.doesNotMatch(
    routes,
    /capabilities: exec\.handle\.capabilities,/,
    'and the right the module claims is never reported as the right of the module'
  );
});

test('A module that is uploaded is not trusted', () => {
  const source = fs.readFileSync(ROUTES, 'utf8');

  // The upload.
  assert.match(
    source,
    /registerVerifiedModule\(pluginId, wasmBytes, expectedSha256, \{[\s\S]{0,40}trusted: false[\s\S]{0,10}\}\)/,
    'the module that is uploaded is not trusted'
  );

  // The catalogue, which the server ships itself.
  assert.match(
    source,
    /registerVerifiedModule\(artifact\.id, artifact\.wasmBytes, artifact\.sha256, \{[\s\S]{0,40}trusted: true[\s\S]{0,10}\}\)/,
    'the catalogue of the server is trusted'
  );
});

/**
 * A module may not run a call that the caller may not make.
 *
 * The intent was the only thing that was asked about, so a module that
 * was asked for a read could write the workspace and publish on the bus —
 * and the caller that was not signed in never heard of it.
 */
test('The caller is asked about every call the module really makes', () => {
  const host = fs.readFileSync(HOST, 'utf8');
  const routes = fs.readFileSync(ROUTES, 'utf8');

  // The host asks about the call, not only about the intent.
  assert.match(
    host,
    /onSyscall \? onSyscall\(sysOp, sysArg\) : true/,
    'the caller is asked about the call the module makes'
  );

  // And the route answers it.
  assert.match(
    routes,
    /sysOp >= 300 && sysOp < 400/,
    'a call that changes the workspace is asked about'
  );
  assert.match(
    routes,
    /callerIsSignedIn\(\)/,
    'a call that reads the workspace needs a caller that is signed in'
  );
});
