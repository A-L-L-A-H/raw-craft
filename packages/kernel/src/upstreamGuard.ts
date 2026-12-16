/**
 * The guard of an upstream address.
 *
 * The workspace calls several upstreams: the edge, the compute sidecar,
 * the core server and the Go control plane. Every one of them is reached
 * over the network, and every one of them may be reached only at an
 * address of the outside — an address of the machine, or the address of
 * the metadata service of the cloud, would take the payload of the
 * workspace to a service that was never registered.
 *
 * The guard was written out again in every one of those places, and the
 * copies did not agree: some of them refused an address that an IPv6
 * address maps, and some of them did not; some of them refused an
 * address that is written as a number, and some of them did not. So the
 * guard refused the thing it promised to refuse — in the shapes that were
 * written in another shape.
 *
 * So the rules live here, and every upstream is held to them.
 */

/**
 * The four parts of an IPv4 address, from the number that holds it.
 */
function ipv4FromNumber(value: number): string {
  return [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff].join('.');
}

/**
 * An IPv4 address that was written as a number.
 *
 * "2130706433" is 127.0.0.1 in base ten, "017700000001" is it in base
 * eight, and "0x7f000001" is it in base sixteen. The parser of the
 * address turns all of them into "127.0.0.1" — so a rule written for the
 * plain form of the address has to be written for these as well, or the
 * address of the machine reaches the upstream through a name that looks
 * like an address of the outside.
 */
function numericAddress(host: string): string | null {
  if (!/^\d+$/.test(host)) {
    const hex = /^0x([0-9a-f]+)$/.exec(host);
    if (!hex) return null;
    return ipv4FromNumber(Number.parseInt(hex[1], 16));
  }
  const value = Number.parseInt(host, host.startsWith('0') && host.length > 1 ? 8 : 10);
  if (!Number.isFinite(value) || value < 0 || value > 0xffffffff) return null;
  return ipv4FromNumber(value);
}

/**
 * Whether an address is one the workspace may not reach.
 *
 * The address is the host of an address, with the brackets of an IPv6
 * address and the zone of a link-local address taken off — because the
 * address a URL keeps is not the shape the rules are written for.
 */
export function isPrivateOrMetadataHost(host: string): boolean {
  const raw = host.toLowerCase();
  const bare = raw.replace(/^\[/, '').replace(/\]$/, '').split('%')[0] ?? '';

  // An IPv4 address that an IPv6 address maps.
  //
  // The address is written in hexadecimal, the way the URL keeps it.
  const mappedIpv4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(bare);
  if (mappedIpv4) {
    const high = Number.parseInt(mappedIpv4[1], 16);
    const low = Number.parseInt(mappedIpv4[2], 16);
    const first = high >> 8;
    const second = high & 0xff;
    const third = low >> 8;
    const fourth = low & 0xff;
    if (
      first === 127 ||
      first === 10 ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 169 && second === 254) ||
      first === 0
    ) {
      return true;
    }
  }

  // An IPv4 address written as a number.
  const numeric = numericAddress(bare);
  if (numeric !== null) {
    if (
      numeric.startsWith('127.') ||
      numeric.startsWith('10.') ||
      numeric.startsWith('192.168.') ||
      numeric.startsWith('169.254.') ||
      numeric.startsWith('0.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(numeric)
    ) {
      return true;
    }
  }

  return (
    bare === 'localhost' ||
    bare === '::1' ||
    bare === '0:0:0:0:0:0:0:1' ||
    bare.endsWith('.local') ||
    bare.endsWith('.internal') ||
    /^127\./.test(bare) ||
    /^10\./.test(bare) ||
    /^192\.168\./.test(bare) ||
    /^169\.254\./.test(bare) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(bare) ||
    /^0\./.test(bare) ||
    // An IPv6 unique-local address (fc00::/7).
    /^f[cd][0-9a-f]{2}:/.test(bare) ||
    // An IPv6 link-local address (fe80::/10).
    /^fe[89ab][0-9a-f]:/.test(bare)
  );
}
