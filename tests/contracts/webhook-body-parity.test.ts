import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildDispatchBody } from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_DIR = path.join(ROOT, 'apps', 'control-plane');

/**
 * The two planes write the same bytes of a delivery.
 *
 * The body of a delivery was a map in Go — and the order of the fields
 * of a map is the order of their names — so the two planes delivered
 * the same event with different bytes. And the signature each made over
 * its own bytes was different — so a subscriber that checked the
 * signature of one plane refused the delivery of the other.
 *
 * The gate used to read the source of both planes and look for the
 * struct and the call. So it passed as long as the names were written
 * down — and the bytes could be anything at all.
 *
 * So the Go plane is asked now — by a program of its own — and the
 * bytes it writes are compared with the bytes this plane writes.
 */

/**
 * The wait of the compiler is named.
 *
 * The default of the test runner is five seconds, and the build of Go
 * when it is cold takes far longer than that — so the runner killed the
 * compiler at the five second mark, and the gate reported the killing
 * as a broken build. The failure was of the wait, and not of the
 * plane.
 */
const GO_BUILD_WAIT_MS = 240_000;

/** The payloads both planes are asked about. */
const PAYLOADS: Array<{ name: string; payload: Record<string, unknown> }> = [
  { name: 'an empty payload', payload: {} },
  { name: 'a plain payload', payload: { a: '1', b: 'two' } },
  {
    name: 'a payload whose fields are out of order',
    payload: { zeta: '1', alpha: '2', middle: '3' },
  },
  {
    name: 'a payload of HTML',
    payload: { html: '<b>a & b</b>' },
  },
  {
    name: 'a payload of quotes and backslashes',
    payload: { text: 'he said "hi" \\ and left', path: 'C:\\temp\\file' },
  },
  {
    name: 'a payload of the line separators of JavaScript',
    payload: { sep: '  ' },
  },
  {
    name: 'a payload of characters of control',
    payload: { bell: '', tab: '\t', newline: '\n' },
  },
  {
    name: 'a payload of numbers',
    payload: { int: 42, negative: -7, decimal: 3.5, big: 1e21 },
  },
  {
    name: 'a payload of arrays and of nothing',
    payload: { list: [1, 'two', false], nothing: null },
  },
  {
    name: 'a payload of letters of another alphabet',
    payload: { text: '日本語 — Ελληνικά — العربية' },
  },
];

interface GoAnswer {
  bodies: string[];
}

function askGo(): GoAnswer {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-body-parity-'));
  const program = path.join(dir, 'main.go');
  fs.writeFileSync(
    program,
    `package main

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/craft-universe/craft-control-plane/internal/webhook"
)

func main() {
	var input struct {
		Cases []struct {
			EventType   string         \`json:"eventType"\`
			WorkspaceID string         \`json:"workspaceId"\`
			Timestamp   string         \`json:"timestamp"\`
			Payload     map[string]any \`json:"payload"\`
		} \`json:"cases"\`
	}
	if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	bodies := make([]string, 0, len(input.Cases))
	for _, c := range input.Cases {
		body, err := webhook.BuildDispatchBody(c.EventType, c.WorkspaceID, c.Timestamp, c.Payload)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		bodies = append(bodies, string(body))
	}
	out, err := json.Marshal(map[string]any{"bodies": bodies})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	os.Stdout.Write(out)
}
`,
    'utf8'
  );

  // The program has to live inside the module — so it can reach the
  // package of the plane.
  // The folder of the probe has a name of its own for this process —
  // so two gates that build a probe at the same moment do not write the
  // same folder. And the name starts with an underscore — so the build
  // of the whole module (`go build ./...`) does not reach it, and a
  // probe left behind by a gate that died cannot break the build of the
  // plane.
  const cmdDir = path.join(
    GO_DIR,
    'cmd',
    `_body-parity-probe-${process.pid}-${Date.now().toString(36)}`
  );
  fs.mkdirSync(cmdDir, { recursive: true });
  fs.copyFileSync(program, path.join(cmdDir, 'main.go'));

  try {
    const cases = PAYLOADS.map((entry) => ({
      eventType: 'brain.task.synced',
      workspaceId: 'ws-studio-zero',
      timestamp: '2026-12-18T00:00:00Z',
      payload: entry.payload,
    }));

    const binary = path.join(dir, 'craft-body-parity');
    const build = spawnSync('go', ['build', '-o', binary, `./cmd/${path.basename(cmdDir)}`], {
      cwd: GO_DIR,
      encoding: 'utf8',
      timeout: GO_BUILD_WAIT_MS,
    });
    assert.equal(build.status, 0, `the probe is built: ${build.stderr.slice(0, 600)}`);

    const answer = spawnSync(binary, [], {
      cwd: GO_DIR,
      input: JSON.stringify({ cases }),
      encoding: 'utf8',
    });
    assert.equal(answer.status, 0, `the probe answers: ${answer.stderr.slice(0, 600)}`);

    return JSON.parse(answer.stdout) as GoAnswer;
  } finally {
    fs.rmSync(cmdDir, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('The two planes write the same bytes of a delivery', { timeout: 300_000 }, () => {
  const go = askGo();

  assert.equal(
    go.bodies.length,
    PAYLOADS.length,
    `the Go plane answered every case: ${go.bodies.length} of ${PAYLOADS.length}`
  );

  const different: string[] = [];
  PAYLOADS.forEach((entry, index) => {
    const goBody = go.bodies[index];
    const tsBody = buildDispatchBody(
      'brain.task.synced',
      'ws-studio-zero',
      '2026-12-18T00:00:00Z',
      entry.payload
    );

    if (goBody !== tsBody) {
      different.push(
        `${entry.name}: Go wrote ${JSON.stringify(goBody)} and this plane wrote ${JSON.stringify(tsBody)}`
      );
    }
  });

  assert.deepEqual(
    different,
    [],
    `both planes write the same bytes: ${different.join(' | ')}`
  );
});

test('The body of a delivery carries the fields the contract names', () => {
  const body = buildDispatchBody(
    'brain.task.synced',
    'ws-studio-zero',
    '2026-12-18T00:00:00Z',
    { a: '1' }
  );

  const parsed = JSON.parse(body) as Record<string, unknown>;
  assert.equal(parsed.eventType, 'brain.task.synced', 'it carries the kind of the event');
  assert.equal(parsed.workspaceId, 'ws-studio-zero', 'and the workspace of it');
  assert.equal(parsed.timestamp, '2026-12-18T00:00:00Z', 'and the time of it');
  assert.deepEqual(parsed.data, { a: '1' }, 'and the payload of it');
});
