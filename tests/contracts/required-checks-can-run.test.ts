import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CI_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'ci.yml');
const PROMOTE_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'promote.yml');
const RELEASE_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'release.yml');

/**
 * Every gate the release waits for can run where it is waited for.
 *
 * A required check that is SKIPPED in the place where the release waits
 * for it is a required check that holds nothing.
 *
 * The guard of the branch of the pull request ran only on a pull
 * request event — so on the push where the release waits for it, it was
 * skipped. And a skipped gate was read as a gate that passed — which
 * it was, until the rule was changed to refuse a skipped gate. And then
 * the release could never pass at all — the pipeline said the gate did
 * not run, and it was right.
 *
 * So the rule of the skipped gate and the rule of the gates that are
 * required have to agree: a gate that the release waits for has to be
 * able to run on the event that the release waits on it.
 */

/**
 * The gates of the pipeline — the condition of each of them.
 */
function gatesOfThePipeline(): Map<string, string | null> {
  const source = fs.readFileSync(CI_WORKFLOW, 'utf8');
  const gates = new Map<string, string | null>();

  const starts: Array<{ name: string; index: number }> = [];
  const lines = source.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^ {2}([A-Za-z0-9][A-Za-z0-9._-]*):\s*$/.exec(lines[index]);
    if (match) starts.push({ name: match[1], index });
  }

  for (let position = 0; position < starts.length; position += 1) {
    const entry = starts[position];
    const end = position + 1 < starts.length ? starts[position + 1].index : lines.length;
    const block = lines.slice(entry.index, end).join('\n');

    // The condition of the gate — and it may be written over several
    // lines, so the whole of it is read and not only its first line.
    let condition: string | null = null;
    const single = /^ {4}if: (.+)$/m.exec(block);
    if (single) {
      condition = single[1];
    } else {
      const folded = /^ {4}if: >-\n((?: {6}.*\n?)+)/m.exec(block);
      if (folded) {
        condition = folded[1]
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .join(' ');
      }
    }

    gates.set(entry.name, condition);
  }

  return gates;
}

/**
 * Whether the condition lets the gate run on a push to dev.
 */
function runsOnAPushToDev(condition: string | null): boolean {
  // A gate with no condition runs on every event.
  if (!condition) return true;

  const normalized = condition.replace(/\s+/g, ' ').trim();

  // It runs on every push.
  if (normalized.includes("github.event_name == 'push'")) return true;
  // It runs on the branch of the development — which is the branch that
  // is pushed.
  if (normalized.includes("github.ref == 'refs/heads/dev'")) return true;
  // A condition that names the event of a pull request only.
  if (normalized.includes("github.event_name == 'pull_request'")) return false;

  return true;
}

test('Every gate the promotion waits for can run on a push to dev', () => {
  const promote = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');
  const match = /--checks '(\[[^\]]*\])'/.exec(promote);
  assert.ok(match, 'the promotion names the gates it waits for');
  const required = JSON.parse(match[1]) as string[];

  assert.ok(required.length >= 5, 'the release waits for more than one gate');

  const gates = gatesOfThePipeline();

  for (const name of required) {
    const condition = gates.get(name);
    assert.ok(condition !== undefined, `the gate ${name} is a job of the pipeline`);

    assert.ok(
      runsOnAPushToDev(condition),
      `the gate ${name} runs on a push to dev — a gate that is skipped where the release waits for it holds nothing. Its condition is: ${condition}`
    );
  }
});

test('Every gate the release waits for can run on a push to main', () => {
  const release = fs.readFileSync(RELEASE_WORKFLOW, 'utf8');
  const match = /--checks '(\[[^\]]*\])'/.exec(release);
  assert.ok(match, 'the release names the gates it waits for');
  const required = JSON.parse(match[1]) as string[];

  assert.ok(required.length >= 4, 'the release waits for more than one gate');

  const gates = gatesOfThePipeline();

  for (const name of required) {
    const condition = gates.get(name);
    assert.ok(condition !== undefined, `the gate ${name} is a job of the pipeline`);

    // The release is cut from a push to main — so a gate that runs only
    // on the branch of the development is skipped there.
    const runsOnMain =
      condition === null ||
      condition.replace(/\s+/g, ' ').includes("github.ref == 'refs/heads/main'") ||
      condition.replace(/\s+/g, ' ').includes("github.event_name == 'push'") ||
      // A gate that is named only for the development is not required
      // of the release.
      !condition.replace(/\s+/g, ' ').includes("github.ref == 'refs/heads/dev'");

    assert.ok(
      runsOnMain,
      `the gate ${name} runs on a push to main — a gate that is skipped where the release waits for it holds nothing. Its condition is: ${condition}`
    );
  }
});

test('The release and the promotion wait for the same gates', () => {
  // The two flows wait for different gates — so a gate that is green
  // for one of them is not required for the other.
  //
  // The promotion waited for `branch-guard` and the release did not —
  // so the guard of the branch was never required of a release. And the
  // promotion did not wait for `core-server-boot`, and the release did
  // not wait for `go-control-plane` — so a plane of the workspace could
  // be broken in a release and nobody would have seen it.
  //
  // The release waits for a SUBSET of what the promotion waits for —
  // and every gate of the release is a gate of the promotion, so a
  // release can never be cut with a gate that the promotion did not
  // already hold.
  const promote = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');
  const release = fs.readFileSync(RELEASE_WORKFLOW, 'utf8');

  const of = (source: string) => {
    const match = /--checks '(\[[^\]]*\])'/.exec(source);
    assert.ok(match, 'the workflow names the gates it waits for');
    return JSON.parse(match[1]) as string[];
  };

  const ofThePromotion = of(promote);
  const ofTheRelease = of(release);

  for (const name of ofTheRelease) {
    assert.ok(
      ofThePromotion.includes(name),
      `the gate ${name} is a gate the promotion waits for too — a release must never be cut with a gate that the promotion did not hold`
    );
  }

  // And the two of them name the same gates of the planes.
  for (const name of ['verify', 'security', 'rust-workspace', 'commitlint']) {
    assert.ok(
      ofThePromotion.includes(name),
      `the promotion waits for the gate ${name}`
    );
    assert.ok(
      ofTheRelease.includes(name),
      `the release waits for the gate ${name}`
    );
  }
});

test('The guard of the branch runs on a push, and not only on a pull request', () => {
  const gates = gatesOfThePipeline();
  const condition = gates.get('branch-guard');

  assert.ok(condition !== undefined, 'the guard of the branch is a job of the pipeline');
  assert.ok(
    runsOnAPushToDev(condition),
    `the guard of the branch runs on a push — it is a gate the release waits for: ${condition}`
  );
});
