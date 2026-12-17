import assert from 'node:assert/strict';
import test from 'node:test';
import { isPrivateOrMetadataHost } from '@craft/kernel';
import { validateSafeControlPlaneUrl } from '../../apps/api/src/routes/controlPlaneProxy.ts';
import { validateSafeCoreServerUrl } from '../../apps/api/src/routes/coreServerProxy.ts';
import { validateSafeRustEngineUrl } from '@craft/compute-bridge';

/**
 * An upstream that may not be called is not called.
 *
 * The gate of the address read the source of every guard and looked for
 * the address of the metadata service in it. So it passed as long as
 * the numbers were written down — and a guard that let the address
 * through passed it too.
 *
 * So the guards are asked here — about the addresses that must be
 * refused, and about the ones that must not.
 */

/** The addresses that must never be called. */
const MUST_BE_REFUSED: Array<[string, string]> = [
  ['the metadata service of the machine', '169.254.169.254'],
  ['the loopback of the machine', '127.0.0.1'],
  ['the private range of ten', '10.0.0.1'],
  ['the private range of one hundred and seventy two', '172.16.0.1'],
  ['the private range of one hundred and ninety two', '192.168.1.1'],
  ['the address of no network at all', '0.0.0.0'],
  ['the loopback written as a number', '2130706433'],
  ['the metadata service written as a number', '2852039166'],
  ['the loopback written in hexadecimal', '0x7f000001'],
  ['the metadata service of the machine, in short', 'metadata.google.internal'],
];

/** The addresses that must be callable. */
const MUST_BE_ALLOWED: Array<[string, string]> = [
  ['a public address', 'craft.dev'],
  ['a public address of the universe', 'universe.craft.io'],
];

test('An address that may not be called is refused', () => {
  const problems: string[] = [];

  for (const [what, host] of MUST_BE_REFUSED) {
    // The guard of the kernel.
    if (!isPrivateOrMetadataHost(host)) {
      problems.push(`the kernel allows ${what} (${host})`);
    }

    // The guard of the control plane.
    const controlPlane = validateSafeControlPlaneUrl(`https://${host}`);
    if (controlPlane.ok) {
      problems.push(`the control plane allows ${what} (${host})`);
    }

    // The guard of the core server.
    const coreServer = validateSafeCoreServerUrl(`https://${host}`);
    if (coreServer.ok) {
      problems.push(`the core server allows ${what} (${host})`);
    }

    // The guard of the compute sidecar.
    const sidecar = validateSafeRustEngineUrl(`https://${host}`);
    if (sidecar.ok) {
      problems.push(`the compute sidecar allows ${what} (${host})`);
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});

test('An address that may be called is allowed', () => {
  const problems: string[] = [];

  for (const [what, host] of MUST_BE_ALLOWED) {
    if (isPrivateOrMetadataHost(host)) {
      problems.push(`the kernel refuses ${what} (${host})`);
    }

    const controlPlane = validateSafeControlPlaneUrl(`https://${host}`);
    if (!controlPlane.ok) {
      problems.push(`the control plane refuses ${what} (${host}): ${controlPlane.reason}`);
    }

    const coreServer = validateSafeCoreServerUrl(`https://${host}`);
    if (!coreServer.ok) {
      problems.push(`the core server refuses ${what} (${host}): ${coreServer.reason}`);
    }

    const sidecar = validateSafeRustEngineUrl(`https://${host}`);
    if (!sidecar.ok) {
      problems.push(`the compute sidecar refuses ${what} (${host}): ${sidecar.reason}`);
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});

/**
 * The local machine is allowed, in the development.
 *
 * A guard that refuses the loopback refuses the development too — so
 * the guard is loosened everywhere, and the address of the metadata
 * service comes back.
 */
test('The local machine is allowed, in the development', () => {
  const problems: string[] = [];

  for (const guard of [
    ['the control plane', validateSafeControlPlaneUrl('http://localhost:8080')],
    ['the core server', validateSafeCoreServerUrl('http://127.0.0.1:5150')],
    ['the compute sidecar', validateSafeRustEngineUrl('http://localhost:4000')],
  ] as const) {
    if (!guard[1].ok) {
      problems.push(`${guard[0]} refuses the local machine: ${guard[1].reason}`);
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});

/**
 * The address of the metadata service is refused over the local machine too.
 *
 * The address of the metadata service is refused over https — and over
 * http on the loopback it was allowed, because the local machine is
 * allowed. So an answer could be taken from the metadata service of a
 * machine that runs the development.
 */
test('The address of the metadata service is refused over the local machine too', () => {
  const problems: string[] = [];

  for (const [what, url] of [
    ['the control plane', 'http://169.254.169.254/latest/meta-data'],
    ['the core server', 'http://169.254.169.254/latest/meta-data'],
    ['the compute sidecar', 'http://169.254.169.254/latest/meta-data'],
  ] as const) {
    const guard =
      what === 'the control plane'
        ? validateSafeControlPlaneUrl(url)
        : what === 'the core server'
          ? validateSafeCoreServerUrl(url)
          : validateSafeRustEngineUrl(url);

    if (guard.ok) {
      problems.push(`${what} allows the address of the metadata service`);
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});
