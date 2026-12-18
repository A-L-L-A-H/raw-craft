import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUBLIC_COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.public.yml');
const DEV_COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');

/**
 * The deployment is exposed to the internet, so it is held to the rules
 * of an exposed deployment.
 *
 * The stack ran as root — `docker inspect` showed no user, and
 * `docker exec ... id` showed uid=0. So a service that was broken, or
 * that was reached by somebody who found a way into it, was root on the
 * host — because the workspace is bind-mounted from the host.
 *
 * And nothing bounded the services: `docker inspect` showed memlimit=0
 * and nanocpus=0 — so one service could use the whole machine and take
 * the others down with it. And there was no restart policy — so a
 * restart of the machine left the workspace down until a person noticed.
 *
 * And the data plane and the interface had no healthcheck — so nothing
 * knew whether they were up.
 *
 * So the deployment is held to four rules, and this gate is what holds
 * it to them:
 *
 *   1. every service runs as a user that is not root
 *   2. every service has a memory limit and a CPU limit
 *   3. every service has a restart policy
 *   4. every service has a healthcheck
 *
 * The gate reads the compose files as the text they are — so it needs
 * no package that is not in the workspace, and it reads the file that
 * is really deployed.
 */

interface ComposeService {
  /** The name of the service. */
  name: string;
  /** The whole block of the service, as it is in the file. */
  block: string;
  /** The line of the file the block starts at — so a failure can be found. */
  line: number;
}

/**
 * The services of a compose file, and the block of each of them.
 *
 * The file is parsed as the text it is — the workspace has no parser of
 * YAML, and a gate that needs one is a gate that does not run.
 *
 * The block of a service is from its name to the name of the next
 * service — the same way `tests/contracts/compose-reachability.test.ts`
 * does it, so a service whose block grew is not cut short.
 */
export function parseComposeServices(source: string): ComposeService[] {
  const lines = source.split('\n');

  // The `services:` block — and the lines of it.
  const servicesAt = lines.findIndex((line) => /^services:\s*$/.test(line));
  assert.ok(servicesAt >= 0, 'the compose file has a `services:` block');

  // The name of every service, and where its block starts.
  //
  // A service of a compose file is at two spaces of indentation — and
  // the keys of a service are at four. So a line at two spaces that
  // ends with a colon is the name of a service.
  const starts: Array<{ name: string; index: number }> = [];
  for (let i = servicesAt + 1; i < lines.length; i += 1) {
    const match = /^ {2}([A-Za-z0-9][A-Za-z0-9._-]*):\s*$/.exec(lines[i]);
    if (match) starts.push({ name: match[1], index: i });
  }

  return starts.map((entry, position) => {
    const end = position + 1 < starts.length ? starts[position + 1].index : lines.length;
    return {
      name: entry.name,
      block: lines.slice(entry.index, end).join('\n'),
      line: entry.index + 1,
    };
  });
}

/**
 * The value of a key of a service.
 *
 * The key is looked for at the indentation of the keys of a service —
 * four spaces — so a key of a nested block is not mistaken for it.
 */
function keyOf(block: string, key: string): string | null {
  const match = new RegExp(`^ {4}${key}:[ \\t]*(.*)$`, 'm').exec(block);
  if (!match) return null;
  return unquote(match[1].trim());
}

/**
 * The value of a key inside a nested block of a service.
 *
 * The nesting is by the indentation — so `memory:` is read out of
 * `deploy` → `resources` → `limits`, and not out of anything else.
 *
 * Each key of the path is looked for under the one before it — so a
 * key of the same name somewhere else in the block is not mistaken for
 * it.
 */
function nestedKeyOf(block: string, path: string[]): string | null {
  const lines = block.split('\n');
  let from = 0;
  let value: string | null = null;

  for (const key of path) {
    let found = -1;
    for (let i = from; i < lines.length; i += 1) {
      const match = /^ {4,10}([A-Za-z0-9][A-Za-z0-9._-]*):[ \t]*(.*)$/.exec(lines[i]);
      if (match && match[1] === key) {
        found = i;
        value = match[2];
        break;
      }
    }
    if (found < 0) return null;
    from = found + 1;
  }

  return value === null ? null : unquote(value.trim());
}

/**
 * The value of a key, without the quotes of the file.
 *
 * The value of a limit of CPU is written as `"2.0"` — because a number
 * with a dot has to be a string for the file of the compose to mean it
 * the same way everywhere. So the quotes are taken off here, and the
 * value is read as the value it is.
 */
function unquote(value: string): string {
  const match = /^(['"])(.*)\1$/.exec(value);
  return match ? match[2] : value;
}

/**
 * The uid the services of a service run as.
 *
 * The value of `user:` is written as `${CRAFT_DEPLOY_UID:-1000}` — so
 * the default is what is read, because that is what the deployment
 * uses when nothing is set.
 */
function uidOf(block: string): number | null {
  const user = keyOf(block, 'user');
  if (!user) return null;

  const match = /^(?:\$\{CRAFT_DEPLOY_UID:-(\d+)\}|(\d+))/.exec(user);
  if (!match) return null;
  return Number(match[1] ?? match[2]);
}

/** The ports a service publishes to the machine. */
function publishedPorts(block: string): string[] {
  const match = /^ {4}ports:\s*$((?:\n {6}- .*)*)/m.exec(block);
  if (!match) return [];
  return match[1]
    .split('\n')
    .map((line) => /- "?([^"\s]+)"?/.exec(line)?.[1] ?? '')
    .filter((port) => port.length > 0);
}

const COMPOSE_FILES = [
  { name: 'the deployment that is exposed to the internet', file: PUBLIC_COMPOSE },
  { name: 'the development', file: DEV_COMPOSE },
];

/**
 * Every service runs as a user that is not root.
 *
 * The containers ran as root — so a service that was reached by
 * somebody was root on the host, because the workspace is bind-mounted
 * from the host. The uid is written down, so it is the same for every
 * service and it is the uid the folders of the workspace are given to.
 */
for (const compose of COMPOSE_FILES) {
  test(`Every service of ${compose.name} runs as a user that is not root`, () => {
    const services = parseComposeServices(fs.readFileSync(compose.file, 'utf8'));
    assert.ok(services.length > 0, 'the compose file has services');

    for (const service of services) {
      const uid = uidOf(service.block);
      assert.ok(
        uid !== null,
        `${service.name} (${compose.file}:${service.line}) names the user it runs as`
      );
      assert.ok(
        uid > 0,
        `${service.name} (${compose.file}:${service.line}) runs as uid ${uid} — it must not be root`
      );
    }
  });
}

/**
 * Every service has a memory limit and a CPU limit.
 *
 * There was no limit at all — `docker inspect` showed memlimit=0 and
 * nanocpus=0 — so one service could take the whole machine, and take
 * the others down with it.
 *
 * The build of the workspace needs far more than the services that only
 * run it — so the build has the higher ceiling, and the runtime has the
 * lower one. A limit that is the same for all of them is a limit that
 * was written without thinking about what each of them does.
 */
for (const compose of COMPOSE_FILES) {
  test(`Every service of ${compose.name} has a memory limit and a CPU limit`, () => {
    const services = parseComposeServices(fs.readFileSync(compose.file, 'utf8'));

    for (const service of services) {
      const memory = nestedKeyOf(service.block, ['deploy', 'resources', 'limits', 'memory']);
      assert.ok(
        memory !== null,
        `${service.name} (${compose.file}:${service.line}) has a memory limit`
      );
      assert.match(
        memory,
        /^\d+(\.\d+)?[kKmMgG]?$/,
        `${service.name} (${compose.file}:${service.line}) names its memory limit: ${memory}`
      );

      const cpus = nestedKeyOf(service.block, ['deploy', 'resources', 'limits', 'cpus']);
      assert.ok(
        cpus !== null,
        `${service.name} (${compose.file}:${service.line}) has a CPU limit`
      );
      assert.match(
        cpus,
        /^\d+(\.\d+)?$/,
        `${service.name} (${compose.file}:${service.line}) names its CPU limit: ${cpus}`
      );
    }
  });
}

/**
 * Every service comes back after a restart of the machine.
 *
 * The services had no restart policy — so the stack stayed down after
 * a restart of the machine, until a person noticed and started it by
 * hand. `unless-stopped` is the policy that brings it back and that
 * still respects a person who stopped it on purpose.
 */
for (const compose of COMPOSE_FILES) {
  test(`Every service of ${compose.name} comes back after a restart of the machine`, () => {
    const services = parseComposeServices(fs.readFileSync(compose.file, 'utf8'));

    for (const service of services) {
      const restart = keyOf(service.block, 'restart');
      assert.ok(
        restart !== null,
        `${service.name} (${compose.file}:${service.line}) has a restart policy`
      );
      assert.equal(
        restart,
        'unless-stopped',
        `${service.name} (${compose.file}:${service.line}) comes back unless it was stopped on purpose`
      );
    }
  });
}

/**
 * Every service says when it is ready.
 *
 * The sidecar and the core server had a healthcheck — and the data
 * plane and the interface had none. So nothing knew whether the two
 * doors of the deployment were open, and a stack that came up with a
 * data plane that had died looked exactly like a stack that was fine.
 */
for (const compose of COMPOSE_FILES) {
  test(`Every service of ${compose.name} says when it is ready`, () => {
    const services = parseComposeServices(fs.readFileSync(compose.file, 'utf8'));

    for (const service of services) {
      assert.match(
        service.block,
        /^ {4}healthcheck:/m,
        `${service.name} (${compose.file}:${service.line}) has a healthcheck`
      );
      assert.match(
        service.block,
        /^ {6}test:/m,
        `${service.name} (${compose.file}:${service.line}) says how it is asked`
      );
      assert.match(
        service.block,
        /^ {6}retries:\s*\d+/m,
        `${service.name} (${compose.file}:${service.line}) says how many times it is asked`
      );
    }
  });
}

/**
 * The healthcheck runs in the image it runs in.
 *
 * The image has neither curl nor wget — so a healthcheck that calls
 * one of them is a healthcheck that never succeeds, and the services
 * that wait for it never start. The image of Go is alpine, and it has
 * no bash either — so the control plane has to ask the address with
 * the shell of the image.
 */
for (const compose of COMPOSE_FILES) {
  test(`The healthcheck of ${compose.name} runs in the image it runs in`, () => {
    const source = fs.readFileSync(compose.file, 'utf8');

    assert.equal(
      /curl\s+-[a-zA-Z]/.test(source),
      false,
      'no healthcheck calls a program the image does not have'
    );
    assert.equal(
      /wget\s+-[a-zA-Z]/.test(source),
      false,
      'nor one it does not have either'
    );

    const services = parseComposeServices(source);
    for (const service of services) {
      // The Rust services and the node services have bash.
      const image = keyOf(service.block, 'image') ?? '';
      if (image.startsWith('node:') || image.startsWith('rust:')) {
        assert.match(
          service.block,
          /\/bin\/bash/,
          `${service.name} (${compose.file}:${service.line}) asks the shell that can open a socket`
        );
      }
      // The image of Go is alpine — it has no bash.
      if (image.startsWith('golang:')) {
        assert.equal(
          /\/bin\/bash/.test(service.block),
          false,
          `${service.name} (${compose.file}:${service.line}) does not ask for bash — the image has none`
        );
        assert.match(
          service.block,
          /"sh"/,
          `${service.name} (${compose.file}:${service.line}) asks the shell the image has`
        );
      }
    }
  });
}

/**
 * The home of the user is a place the user can write to.
 *
 * The image of node has `HOME=/root` — and the home of root is not
 * written by a service that is not root. So npm and next stopped with
 * "permission denied" on their own cache. The image of Go has the same
 * home, and the same problem — and its cache of the compiler lives
 * there.
 */
for (const compose of COMPOSE_FILES) {
  test(`The home of the services of ${compose.name} is a place they can write to`, () => {
    const services = parseComposeServices(fs.readFileSync(compose.file, 'utf8'));

    for (const service of services) {
      const image = keyOf(service.block, 'image') ?? '';
      const needsHome = image.startsWith('node:') || image.startsWith('golang:');
      if (!needsHome) continue;

      const home = nestedKeyOf(service.block, ['environment', 'HOME']);
      assert.ok(
        home !== null,
        `${service.name} (${compose.file}:${service.line}) names the home of the user`
      );
      assert.ok(
        !home.startsWith('/root'),
        `${service.name} (${compose.file}:${service.line}) has the home ${home} — the home of root is not its own`
      );
    }
  });
}

/**
 * The planes of the inside are not published.
 *
 * The deployment is for the people who are not on the machine — so only
 * the two doors they need are open: the interface and the data plane.
 *
 * The compute sidecar, the Rust core server and the Go control plane are
 * services of the workspace — so they are exposed to the network of the
 * containers, and they are not published to the machine.
 */
test('The planes of the inside are not published by the deployment', () => {
  const services = parseComposeServices(fs.readFileSync(PUBLIC_COMPOSE, 'utf8'));

  for (const internal of ['server-rust', 'core-server-rust', 'control-plane-go']) {
    const service = services.find((entry) => entry.name === internal);
    assert.ok(service, `${internal} is a service of the deployment`);

    assert.deepEqual(
      publishedPorts(service.block),
      [],
      `${internal} (${PUBLIC_COMPOSE}:${service.line}) is not published — it is a service of the workspace, and not a door into it`
    );
    assert.match(
      service.block,
      /^ {4}expose:/m,
      `${internal} (${PUBLIC_COMPOSE}:${service.line}) is exposed to the network of the containers`
    );
  }
});

/**
 * Only the two doors are open.
 *
 * The deployment publishes the interface and the data plane — and
 * nothing else. A port that is published by accident is a door into
 * the workspace that nobody chose to open.
 */
test('The deployment publishes only the interface and the data plane', () => {
  const services = parseComposeServices(fs.readFileSync(PUBLIC_COMPOSE, 'utf8'));

  const published: string[] = [];
  for (const service of services) {
    published.push(...publishedPorts(service.block).map((port) => `${service.name}:${port}`));
  }

  assert.deepEqual(
    published.sort(),
    ['api-fastify:3000:3000', 'web-nextjs:3001:3001'],
    'the deployment publishes the data plane and the interface — and nothing else'
  );
});
