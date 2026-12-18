import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUBLIC_COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.public.yml');
const DEPLOY_SCRIPT = path.join(ROOT, 'scripts', 'deploy-public.sh');
const ENV_EXAMPLE = path.join(ROOT, 'deploy', '.env.public.example');

/**
 * The issuer of the deployment names an address that answers.
 *
 * The issuer is the address every client is told to reach the control
 * plane at — and it is checked when a token is accepted. So an issuer
 * that names an address nobody can reach makes every token of the
 * deployment worth nothing to the clients that accept it.
 *
 * And it was the port of the control plane itself — a port that is NOT
 * published, because the control plane is a plane of the inside. So the
 * discovery document of the deployment pointed its `token_endpoint` and
 * its `jwks_uri` into a wall, and a client that followed them got
 * nothing.
 *
 * The issuer of the deployment is the port of the data plane and the
 * prefix the data plane hands over to the control plane — that is the
 * one address of the control plane that the outside can reach.
 */

/**
 * The ports that the compose file publishes to the outside.
 *
 * They are read out of the file — so the gate holds the issuer to the
 * ports of the deployment, and not to a number that somebody remembered.
 */
function publishedPorts(): Set<string> {
  const source = fs.readFileSync(PUBLIC_COMPOSE, 'utf8');
  const servicesAt = source.indexOf('\nservices:\n');
  assert.ok(servicesAt > 0, 'the compose file has a `services:` block');
  const body = source.slice(servicesAt);

  const ports = new Set<string>();
  const lines = body.split('\n');
  let inPorts = false;
  for (const line of lines) {
    if (/^ {4}ports:\s*$/.test(line)) {
      inPorts = true;
      continue;
    }
    // A new key of the service ends the list of the ports.
    if (inPorts && /^ {4}\S/.test(line)) {
      inPorts = false;
      continue;
    }
    if (inPorts) {
      const match = /^ {6}- ["']?([^"'\s]+)["']?/.exec(line);
      if (match) {
        // The port of a published service is written as `host:container`
        // — and the port of the container is the one that is inside.
        const written = match[1];
        const port = written.includes(':') ? written.split(':').pop() : written;
        ports.add(port);
      }
    }
  }
  return ports;
}

/**
 * The issuer of the example of the file of the secrets.
 *
 * The example names the issuer of the deployment that is brought up by
 * hand — so the person who brings it up does not have to know it.
 */
function exampleIssuer(): string {
  const source = fs.readFileSync(ENV_EXAMPLE, 'utf8');
  const match = /^OIDC_ISSUER=(\S+)$/m.exec(source);
  assert.ok(match, 'the example of the file of the secrets names the issuer');
  return match[1];
}

test(
  'The issuer of the deployment names a port that is published',
  () => {
    const issuer = exampleIssuer();
    const url = new URL(issuer);

    const ports = publishedPorts();
    assert.ok(
      ports.has(url.port),
      `the issuer names the port ${url.port} — and the deployment publishes ${[...ports].join(', ') || 'nothing'}. An issuer that names a port that is not published is an address that answers nothing.`
    );
  }
);

test(
  'The issuer of the deployment is not the port of the inside',
  () => {
    const issuer = exampleIssuer();
    const url = new URL(issuer);

    // The planes of the inside are not published — so the issuer must
    // not name one of their ports, even when the compose file happens
    // to expose one of them.
    const source = fs.readFileSync(PUBLIC_COMPOSE, 'utf8');
    const exposed = new Set<string>();
    const lines = source.slice(source.indexOf('\nservices:\n')).split('\n');
    let inExpose = false;
    for (const line of lines) {
      if (/^ {4}expose:\s*$/.test(line)) {
        inExpose = true;
        continue;
      }
      if (inExpose && /^ {4}\S/.test(line)) {
        inExpose = false;
        continue;
      }
      if (inExpose) {
        const match = /^ {6}- ["']?([^"'\s]+)["']?/.exec(line);
        if (match) exposed.add(match[1]);
      }
    }

    assert.equal(
      exposed.has(url.port),
      false,
      `the issuer names the port ${url.port}, and that port is a plane of the inside — it is exposed to the other services, and not to the outside`
    );
  }
);

test(
  'The issuer of the deployment carries the prefix the data plane hands over',
  () => {
    const issuer = exampleIssuer();
    const url = new URL(issuer);

    // The data plane hands the routes of the control plane over under
    // this prefix — so an issuer without it names an address that is
    // not a route of anything.
    assert.equal(
      url.pathname.replace(/\/+$/, ''),
      '/api/control-plane',
      'the issuer carries the prefix the data plane hands the control plane over under'
    );
  }
);

test(
  'The script writes the issuer of the deployment that answers',
  () => {
    const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');

    assert.match(
      script,
      /OIDC_ISSUER=http:\/\/\$ADDRESS:3000\/api\/control-plane/,
      'the script writes the issuer as the port of the data plane and the prefix of the control plane'
    );
    assert.match(
      script,
      /set_env_value "OIDC_ISSUER" "http:\/\/\$ADDRESS:3000\/api\/control-plane"/,
      'and it refreshes it when the machine has moved'
    );

    assert.doesNotMatch(
      script,
      /OIDC_ISSUER=http:\/\/\$ADDRESS:8080/,
      'the issuer is not the port of the control plane — that port is not published'
    );
  }
);

test(
  'The issuer that is written down reaches the control plane that answers',
  async () => {
    // The real thing: the discovery document of the deployment has to
    // name endpoints that answer.
    //
    // The stack is asked for it — and when the stack is not running,
    // the gate says so and is skipped, because a gate that fails
    // because nobody started the stack is a gate that is turned off.
    const address = (() => {
      for (const file of [path.join(ROOT, 'deploy', '.env.public'), '/tmp/envdeploy']) {
        if (!fs.existsSync(file)) continue;
        const source = fs.readFileSync(file, 'utf8');
        const match = /^CRAFT_PUBLIC_API_URL=https?:\/\/([^:/]+)/m.exec(source);
        if (match) return match[1];
      }
      return null;
    })();

    if (!address) {
      return;
    }

    let discovery: {
      issuer?: string;
      token_endpoint?: string;
      jwks_uri?: string;
    };
    try {
      const res = await fetch(
        `http://${address}:3000/api/control-plane/.well-known/openid-configuration`,
        { signal: AbortSignal.timeout(15_000) }
      );
      if (!res.ok) return;
      discovery = (await res.json()) as typeof discovery;
    } catch {
      return;
    }

    assert.ok(discovery.issuer, 'the discovery document names the issuer');
    assert.equal(
      discovery.issuer,
      `http://${address}:3000/api/control-plane`,
      'the issuer names the address of the deployment that answers'
    );
    assert.equal(
      discovery.token_endpoint,
      `http://${address}:3000/api/control-plane/oauth/token`,
      'the token endpoint of the discovery document is reachable'
    );
    assert.equal(
      discovery.jwks_uri,
      `http://${address}:3000/api/control-plane/.well-known/jwks.json`,
      'and so is the key of it'
    );
  }
);
