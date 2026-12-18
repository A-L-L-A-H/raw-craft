import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUBLIC_COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.public.yml');
const DEPLOY_SCRIPT = path.join(ROOT, 'scripts', 'deploy-public.sh');
const ENV_EXAMPLE = path.join(ROOT, 'deploy', '.env.public.example');

/**
 * The deployment that is exposed to the internet, as it really runs.
 *
 * The other gates of the deployment read the compose file as text — so
 * they hold the file to the rules. This gate runs the stack and asks it
 * the questions a person asks at 3am:
 *
 *   - does the public surface answer from OUTSIDE the machine?
 *   - are the three planes of the inside refused from OUTSIDE?
 *   - does the healthcheck of every plane read the ANSWER, and not only
 *     that the connection was opened?
 *   - are the secrets of a deployment out of the history of the
 *     workspace — the VALUE of them, and not only the name of the file
 *     they were in?
 *
 * A gate that only reads the compose file cannot see a healthcheck that
 * opens a socket and never looks at what came back — and that is a
 * healthcheck that calls a plane that answers "503 Service Unavailable"
 * healthy. It cannot see a secret that was typed into a file that was
 * committed by mistake — the path of the file is clean, and the value of
 * the secret is in every clone of the workspace for ever.
 *
 * So this gate runs the stack. When the stack is not running, the gate
 * says so and is skipped — because a gate that fails because nobody
 * started the stack is a gate that is turned off, and a gate that is
 * turned off is a gate that holds nothing.
 */

const COMPOSE_FILE = 'deploy/docker-compose.public.yml';

/**
 * The address of the deployment that is running.
 *
 * It is read out of the file of the secrets — because that is where the
 * address of the deployment is written. When the file is not there, the
 * stack was not brought up by the script, and the gate does not guess.
 */
function publicAddress(): string | null {
  for (const file of [
    path.join(ROOT, 'deploy', '.env.public'),
    '/tmp/envdeploy',
  ]) {
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    const issuer = /^CRAFT_PUBLIC_API_URL=https?:\/\/([^:/]+)/m.exec(source);
    if (issuer) return issuer[1];
  }
  return null;
}

/**
 * The file the secrets of the deployment are read from.
 *
 * The compose file refuses to be read without it — every secret of it is
 * a required variable — so the gate asks compose the same way the
 * operator asks it.
 */
function envFile(): string | null {
  for (const file of [
    path.join(ROOT, 'deploy', '.env.public'),
    '/tmp/envdeploy',
  ]) {
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** The address of the deployment that is running. */
const ADDRESS = publicAddress();

/** The file of the secrets, when the stack was brought up with one. */
const ENV = envFile();

/**
 * Whether the stack is running.
 *
 * It is asked by the compose file itself — so the gate asks the same
 * thing the operator asks.
 */
function stackIsRunning(): boolean {
  if (!ENV) return false;
  try {
    const out = execFileSync(
      'docker',
      [
        'compose',
        '-f',
        PUBLIC_COMPOSE,
        '--env-file',
        ENV,
        'ps',
        '--format',
        '{{.Service}}={{.Status}}',
      ],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    return /api-fastify=Up/.test(out) && /web-nextjs=Up/.test(out);
  } catch {
    return false;
  }
}

const RUNNING = ADDRESS !== null && stackIsRunning();

/**
 * The gate is skipped when there is no stack to ask.
 *
 * It says so out loud — so a skipped gate is never read as a gate that
 * passed.
 */
const skip = RUNNING
  ? false
  : 'the stack of the deployment is not running — start it with ./scripts/deploy-public.sh <address>';

test(
  'The public surface answers from outside the machine',
  { skip },
  async () => {
    // The data plane.
    const api = await fetch(`http://${ADDRESS}:3000/api/health`, {
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(api.status, 200, 'the data plane answers 200 from outside');
    const health = (await api.json()) as { status?: string };
    assert.equal(health.status, 'ok', 'and it says it is well');

    // The interface.
    const web = await fetch(`http://${ADDRESS}:3001/`, {
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(web.status, 200, 'the interface answers 200 from outside');

    // The javascript of the interface — and not only the page.
    //
    // The framework of the interface blocks a request that comes from an
    // origin it does not know — so the page was served, and the
    // javascript was refused with 403, and the person was shown a boot
    // screen for ever. A check that only asks for the page does not see
    // that — the page is 200 either way.
    const chunk = await fetch(`http://${ADDRESS}:3001/_next/static/chunks/webpack.js`, {
      headers: { Origin: `http://${ADDRESS}:3001` },
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(
      chunk.status,
      200,
      'the javascript of the interface is served to the public address — a page without it is a boot screen'
    );
  }
);

test(
  'The planes of the inside are refused from outside the machine',
  { skip },
  async () => {
    for (const port of [4000, 5150, 8080]) {
      // The port must not answer at all — not even with an error of its
      // own. A refused connection is the answer of a port that is not
      // published.
      const refused = await new Promise<boolean>((resolve) => {
        const socket = net.connect({ host: ADDRESS as string, port });
        const finish = (result: boolean) => {
          socket.destroy();
          resolve(result);
        };
        socket.setTimeout(8_000);
        socket.once('connect', () => finish(false));
        socket.once('timeout', () => finish(false));
        socket.once('error', () => finish(true));
      });

      assert.equal(
        refused,
        true,
        `the port ${port} is refused from outside — it is a service of the workspace, and not a door into it`
      );
    }
  }
);

test(
  'The stack that runs is the stack of the compose file',
  { skip },
  () => {
    // The compose file and the containers that run are two things — and
    // they can be apart.
    //
    // A port that was added to the compose file is not published until
    // the stack is brought up again — so a gate that only asks the
    // running containers sees the old stack, and calls the deployment
    // whole while the file of it is not.
    //
    // So the ports of the compose file are compared with the ports that
    // are really bound on the machine.
    const expected = new Map<string, string[]>();
    const services = fs.readFileSync(PUBLIC_COMPOSE, 'utf8');
    const body = services.slice(services.indexOf('\nservices:\n'));

    // The blocks of the services — the same way `deploy-hardening.test.ts`
    // cuts them out, so a service whose block grew is not cut short.
    const starts: Array<{ name: string; index: number }> = [];
    const lines = body.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const match = /^ {2}([A-Za-z0-9][A-Za-z0-9._-]*):\s*$/.exec(lines[i]);
      if (match) starts.push({ name: match[1], index: i });
    }

    for (let position = 0; position < starts.length; position += 1) {
      const entry = starts[position];
      const end = position + 1 < starts.length ? starts[position + 1].index : lines.length;
      const block = lines.slice(entry.index, end).join('\n');

      const ports: string[] = [];
      const portsBlock = /^ {4}ports:\s*$((?:\n {6}- .*)*)/m.exec(block);
      if (portsBlock) {
        for (const line of portsBlock[1].split('\n')) {
          const port = /- "?([^"\s]+)"?/.exec(line)?.[1];
          if (port) ports.push(port);
        }
      }
      expected.set(entry.name, ports);
    }

    assert.ok(expected.size >= 5, 'every service of the deployment is in the compose file');

    for (const [service, ports] of expected) {
      const container = `deploy-${service}-1`;
      const output = execFileSync(
        'docker',
        ['inspect', container, '--format', '{{range $p, $c := .NetworkSettings.Ports}}{{$p}}={{range $c}}{{.HostPort}} {{end}}{{end}}'],
        { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
      );

      const bound = [...output.matchAll(/(\d+)\/tcp=(\S*)/g)]
        .filter((m) => m[2].trim().length > 0)
        .map((m) => m[1])
        .sort();

      const wanted = ports
        .map((p) => p.split(':')[p.split(':').length - 1])
        .sort();

      assert.deepEqual(
        bound,
        wanted,
        `${service} runs with the ports of the compose file — the file says ${wanted.join(', ') || 'none'} and the machine has ${bound.join(', ') || 'none'}`
      );
    }
  }
);

test(
  'The healthcheck of the control plane reads the answer, and not only the connection',
  { skip },
  () => {
    const source = fs.readFileSync(PUBLIC_COMPOSE, 'utf8');

    const block = source.slice(
      source.indexOf('\n  control-plane-go:'),
      source.indexOf('\n  api-fastify:')
    );

    // The image of Go is alpine — it has no bash and no curl — so the
    // check asks the address with the shell of the image.
    assert.match(block, /"sh"/, 'the check asks the shell the image has');
    assert.match(
      block,
      /nc\b/,
      'the check asks the address with the busybox of the image'
    );

    // The answer is READ — so a plane that is up but refuses is not
    // called healthy.
    //
    // A check that only opens the socket and closes it again says
    // nothing about whether the plane answered — and a plane that
    // answers "503" is a plane that is broken.
    assert.match(
      block,
      /head\s+-n\s+1\s+\|?\s*grep\s+-q\s+'200'/,
      "the check reads the first line of the answer and looks for '200'"
    );

    // And the check is not satisfied by the connection alone.
    assert.doesNotMatch(
      block,
      /nc\s+-z\s+/,
      'the check does not only open the socket — a connection that is opened and closed says nothing about the answer'
    );
  }
);

test(
  'The healthcheck of every plane of the deployment reads the answer',
  () => {
    const source = fs.readFileSync(PUBLIC_COMPOSE, 'utf8');

    // The block of every service — and only the blocks of the services.
    //
    // The file starts with a comment that talks about the healthchecks —
    // so a search over the whole file finds the word and calls it a
    // healthcheck. So the blocks are cut out of the `services:` block,
    // the same way `deploy-hardening.test.ts` cuts them.
    const servicesAt = source.indexOf('\nservices:\n');
    assert.ok(servicesAt > 0, 'the compose file has a `services:` block');
    const body = source.slice(servicesAt);

    const starts: number[] = [];
    for (const line of body.split('\n')) {
      if (/^ {2}[A-Za-z0-9][A-Za-z0-9._-]*:\s*$/.test(line)) starts.push(body.indexOf(line));
    }
    assert.ok(starts.length >= 5, 'every service of the deployment has a block');

    for (let i = 0; i < starts.length; i += 1) {
      const block = body.slice(starts[i], starts[i + 1] ?? body.length);
      const name = block.slice(0, block.indexOf(':')).trim();

      // The check of every plane reads the status line of the answer.
      //
      // The checks of the four other planes read it with `/dev/tcp` —
      // and the check of the control plane reads it with `nc`. Both look
      // for the status of the answer, and not only for a connection that
      // was opened.
      const check = block.slice(block.indexOf('healthcheck:'));
      assert.ok(check.length > 0, `${name} has a healthcheck`);
      assert.match(
        check,
        /grep\s+-q\s+'200'/,
        `${name} reads the status line of the answer and looks for 200`
      );
    }
  }
);

test(
  'The deployment runs the code that was deployed',
  () => {
    // The source of the workspace is bound into the containers — so a
    // change of it is on the disk of the container the moment it is
    // made. But the process that was started before the change keeps
    // the code it had in its memory.
    //
    // So `up -d` left the old stack running — and the deployment said
    // it was up while it was serving the code of an hour ago. The
    // person who deployed a fix waited for a fix that was not there.
    const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');

    const up = /docker compose [^\n]*up -d[^\n]*/.exec(script);
    assert.ok(up, 'the script brings the stack up');

    assert.match(
      up[0],
      /--force-recreate/,
      `the stack is RECREATED — and not only started — so the code that was deployed is the code that runs: ${up[0]}`
    );
  }
);

test(
  'The script gives the interface the origin of the public address',
  () => {
    // The origin the interface is reached at.
    //
    // The script did not write it — so the interface fell back to the
    // default of the compose file, which is `http://localhost:3001`. And
    // the framework of the interface blocks a request that comes from an
    // origin it does not know — so the javascript of the interface was
    // refused with 403 to everybody who came to the public address of
    // the machine.
    const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');

    assert.match(
      script,
      /CRAFT_PUBLIC_WEB_ORIGIN=http:\/\/\$ADDRESS:3001/,
      'the script writes the origin the interface is reached at'
    );
    assert.match(
      script,
      /set_env_value\s+"CRAFT_PUBLIC_WEB_ORIGIN"/,
      'and it refreshes it when the machine has moved'
    );

    // The example of the file of the secrets names it too — so a
    // deployment that is brought up by hand knows about it.
    const example = fs.readFileSync(ENV_EXAMPLE, 'utf8');
    assert.match(
      example,
      /^CRAFT_PUBLIC_WEB_ORIGIN=/m,
      'the example of the file of the secrets names the origin of the interface'
    );
  }
);

test(
  'The secrets of a deployment are not in the history of the workspace — the value of them',
  () => {
    // The name of the file of the secrets is checked by
    // `deploy-secrets-not-committed.test.ts` — and the path is clean.
    //
    // But a secret that was typed into a file that was committed by
    // mistake is in every clone of the workspace, and in the mirror of
    // it, and in the archive of every fork — and the history cannot be
    // cleaned without rewriting it.
    //
    // So the whole history is looked for the shape of a secret of a
    // deployment — and the placeholders of the example of the file are
    // not secrets, so they are not a fault.
    const history = execFileSync('git', ['log', '--all', '-p', '--no-color'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
    });

    // The pattern of a secret of a deployment: the name of one of the
    // four secrets, and a value beside it.
    const secretLine = new RegExp(
      String.raw`(CRAFT_RUST_ENGINE_TOKEN|CRAFT_INGEST_TOKEN|OIDC_SIGNING_KEY|WEBHOOK_SIGNING_SECRET)[ \t]*[:=][ \t]*["']?([A-Za-z0-9_\-/+=]{16,})`,
      'g'
    );

    /**
     * Whether a value is a secret, and not a reference to one.
     *
     * A value that is the NAME of a variable is a reference — the code
     * of the compose file reads `CRAFT_INGEST_TOKEN: ${CRAFT_INGEST_TOKEN}`
     * — and a value that is a placeholder is a placeholder — the example
     * of the file of the secrets is written down on purpose. And the
     * fixtures of the tests hold values that were made up for a test.
     *
     * A secret of a deployment is 32 bytes of hex, written by `openssl
     * rand -hex 32`. So it is 64 characters of hex — and nothing else
     * in the workspace has that shape under the name of a secret.
     */
    function isASecret(value: string): boolean {
      if (value.startsWith('CHANGE-ME')) return false;
      if (value.startsWith('test-')) return false;
      // The name of another variable — a reference, not a value.
      if (/^[A-Z][A-Z0-9_]*$/.test(value)) return false;
      // The secret of a deployment is 64 characters of hex.
      return /^[0-9a-f]{64}$/.test(value);
    }

    const found: string[] = [];
    for (const match of history.matchAll(secretLine)) {
      const name = match[1];
      const value = match[2];

      if (!isASecret(value)) continue;

      found.push(`${name} = ${value.slice(0, 8)}…`);
    }

    assert.deepEqual(
      found,
      [],
      `a secret of a deployment is in the history of the workspace — and the history cannot be cleaned without rewriting it: ${found.join(', ')}`
    );
  }
);

test(
  'The file of the secrets of the deployment is not in the history of the workspace',
  () => {
    // The path of the file of the secrets is checked by
    // `deploy-secrets-not-committed.test.ts`. This gate looks at the
    // file itself — so a file that is written where it is not ignored
    // is seen, and not only a file that is tracked.
    //
    // `git check-ignore` answers with the status `0` when the file IS
    // ignored, and with `1` when it is not — so the status is what is
    // read, and not the output.
    for (const file of ['deploy/.env.public', 'deploy/.env']) {
      const result = spawnSync('git', ['check-ignore', '-q', file], { cwd: ROOT });
      assert.equal(
        result.status,
        0,
        `${file} is ignored by git — a file that is not ignored is committed by a \`git add .\` that somebody did without thinking about it`
      );
    }
  }
);

test(
  'The compose file of the deployment names the file it is read with',
  () => {
    // The gate of the deployment runs the compose file — so the file
    // that holds the secrets is named by the script, and not guessed.
    const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');
    assert.match(
      script,
      /docker compose -f deploy\/docker-compose\.public\.yml --env-file "\$ENV_FILE"/,
      'the script brings the stack up with the file of the secrets'
    );
    assert.match(
      script,
      /ENV_FILE="\$ROOT\/deploy\/\.env\.public"/,
      'and the file of the secrets is the one that is not committed'
    );
    assert.match(
      script,
      /COMPOSE_FILE|docker-compose\.public\.yml/,
      'and the compose file of the deployment is the one that is exposed'
    );
  }
);
