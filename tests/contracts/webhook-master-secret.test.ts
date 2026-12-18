import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_DIR = path.join(ROOT, 'apps', 'control-plane');

/**
 * The signature of the master secret is not given to anybody.
 *
 * The dispatch of a webhook returned the signature of the master
 * secret — and the inbound route checks the very same secret. So any
 * caller of the dispatch could sign a webhook of its own, and the
 * inbound route would take it as one that was really sent.
 *
 * The gate used to read the source of the plane and look for the word
 * of the master secret. So it passed as long as the word was written
 * down — and the plane could hand the signature to anybody.
 *
 * So the plane is asked now — by a program of its own — and what it
 * hands back is what the gate looks at.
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

function askGo(): { signature: string; timestamp: string; deliveries: number } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-master-secret-'));
  // The folder of the probe has a name of its own for this process.
  //
  // It used to be a fixed name — and two gates built the same folder at
  // the same moment, so one of them found a half-written file, and the
  // build failed with nothing in the output.
  //
  // The name starts with an underscore — so the build of the whole
  // module (`go build ./...`) does not reach it, and a probe that was
  // left behind by a gate that died cannot break the build of the
  // plane.
  const cmdDir = path.join(
    GO_DIR,
    'cmd',
    `_master-secret-probe-${process.pid}-${Date.now().toString(36)}`
  );
  fs.mkdirSync(cmdDir, { recursive: true });

  try {
    fs.writeFileSync(
      path.join(cmdDir, 'main.go'),
      `package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"

	"github.com/craft-universe/craft-control-plane/internal/webhook"
)

func main() {
	hub := webhook.NewHub([]byte("test-webhook-hmac-secret-256bit"))
	_, signature, timestamp := hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	out, err := json.Marshal(map[string]any{
		"signature":  signature,
		"timestamp":  timestamp,
		"deliveries": len(hub.ListDeliveries("ws-studio-zero", 50)),
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	os.Stdout.Write(out)
}
`,
      'utf8'
    );

    const binary = path.join(dir, 'craft-master-secret');
    const build = spawnSync(
      'go',
      ['build', '-o', binary, `./cmd/${path.basename(cmdDir)}`],
      { cwd: GO_DIR, encoding: 'utf8', timeout: GO_BUILD_WAIT_MS }
    );
    assert.equal(build.status, 0, `the probe is built: ${build.stderr.slice(0, 600)}`);

    const answer = spawnSync(binary, [], {
      cwd: GO_DIR,
      encoding: 'utf8',
    });
    assert.equal(answer.status, 0, `the probe answers: ${answer.stderr.slice(0, 600)}`);

    return JSON.parse(answer.stdout) as {
      signature: string;
      timestamp: string;
      deliveries: number;
    };
  } finally {
    fs.rmSync(cmdDir, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('The signature of the master secret is not given to anybody', { timeout: 300_000 }, () => {
  const answer = askGo();

  assert.equal(
    answer.signature,
    '',
    `the dispatch hands back no signature of the master secret: ${JSON.stringify(answer.signature)}`
  );
  assert.notEqual(
    answer.signature,
    'test-webhook-hmac-secret-256bit',
    'and the secret itself is never what is handed back'
  );
});

/**
 * A delivery that was not signed is not kept.
 *
 * The route of the inbound is not authenticated — so anybody who could
 * reach it could fill the memory of the machine with bodies of their
 * own making, and every one of them was kept.
 */
test('A delivery that was not signed is not kept', { timeout: 300_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-inbound-'));
  // The folder of the probe has a name of its own for this process, and
  // the name starts with an underscore — so the build of the whole
  // module does not reach it.
  const cmdDir = path.join(
    GO_DIR,
    'cmd',
    `_inbound-probe-${process.pid}-${Date.now().toString(36)}`
  );
  fs.mkdirSync(cmdDir, { recursive: true });

  try {
    fs.writeFileSync(
      path.join(cmdDir, 'main.go'),
      `package main

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/craft-universe/craft-control-plane/internal/webhook"
)

func main() {
	hub := webhook.NewHub([]byte("test-webhook-hmac-secret-256bit"))
	// A body that carries no signature at all.
	_, err := hub.ReceiveInbound("ws-studio-zero", "attacker", "brain.task.synced", "1700000000", "", "a body of the attacker")
	kept := len(hub.ListDeliveries("ws-studio-zero", 50))
	out, err2 := json.Marshal(map[string]any{
		"err":  err != nil,
		"kept": kept,
	})
	if err2 != nil {
		fmt.Fprintln(os.Stderr, err2)
		os.Exit(1)
	}
	os.Stdout.Write(out)
}
`,
      'utf8'
    );

    const binary = path.join(dir, 'craft-inbound');
    const build = spawnSync(
      'go',
      ['build', '-o', binary, `./cmd/${path.basename(cmdDir)}`],
      { cwd: GO_DIR, encoding: 'utf8', timeout: GO_BUILD_WAIT_MS }
    );
    assert.equal(build.status, 0, `the probe is built: ${build.stderr.slice(0, 600)}`);

    const answer = spawnSync(binary, [], { cwd: GO_DIR, encoding: 'utf8' });
    assert.equal(answer.status, 0, `the probe answers: ${answer.stderr.slice(0, 600)}`);

    const result = JSON.parse(answer.stdout) as { err: boolean; kept: number };
    assert.equal(result.err, true, 'the delivery of no signature is refused');
    assert.equal(
      result.kept,
      0,
      `and it is not kept — so the memory of the machine is not filled with bodies of an attacker: ${result.kept}`
    );
  } finally {
    fs.rmSync(cmdDir, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
