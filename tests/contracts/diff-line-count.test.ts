import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildUnifiedDiff,
  countChangedLines,
} from '../../apps/coding-agent/ts-cli/src/toolSandbox.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SANDBOX = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'toolSandbox.ts');

function fileOf(lines: number): string {
  return Array.from({ length: lines }, (_, i) => `line ${i + 1}`).join('\n');
}

/**
 * A change of one line is a change of one line.
 *
 * The change was found by comparing the lines of the two texts by their
 * place — so a line that was added in the middle moved every line after
 * it, and every one of them was counted as changed. So a change of one
 * line in the middle of a file of a hundred lines was counted as a
 * change of a hundred lines — and the ceiling of the policy refused a
 * change that was small, and let through a change that was not.
 */
test('A change of one line is a change of one line', () => {
  const before = fileOf(100);

  // A line that was added in the middle.
  const inserted = before.replace('line 50', 'line 50 (inserted)\nline 50b');
  assert.equal(
    countChangedLines(before, inserted),
    3,
    'a line that was added in the middle moves no other line'
  );

  // A line that was changed.
  const changed = before.replace('line 50', 'line fifty');
  assert.equal(countChangedLines(before, changed), 2, 'a line that was changed is two lines');

  // A line that was removed.
  const removed = before.replace('line 50\n', '');
  assert.equal(countChangedLines(before, removed), 1, 'a line that was removed is one line');

  // A line that was added at the end.
  const appended = `${before}\nline 101`;
  assert.equal(countChangedLines(before, appended), 1, 'a line that was added at the end is one line');
});

/**
 * The preview of the change shows the change.
 *
 * It was found by the place of the lines too — so the preview of a
 * change of one line in the middle of a file held a hundred lines, and
 * the person reading it could not tell what had changed.
 */
test('The preview of the change shows the change', () => {
  const before = fileOf(100);
  const inserted = before.replace('line 50', 'line 50 (inserted)\nline 50b');

  const diff = buildUnifiedDiff('a.ts', before, inserted);
  const changedLines = diff
    .split('\n')
    .filter((line) => /^\s*[-+]/.test(line) && !/^\s*[-+]{3}/.test(line));
  assert.equal(
    changedLines.length,
    3,
    `the preview holds the change and not the file: ${changedLines.length}`
  );
  assert.match(diff, /\+.*line 50 \(inserted\)/, 'and the line that was added is in it');
});

/**
 * A change of nothing is a change of nothing.
 *
 * And a file that is empty is a file that is empty.
 */
test('A change of nothing is a change of nothing', () => {
  const before = fileOf(20);
  assert.equal(countChangedLines(before, before), 0, 'the same text is no change');
  assert.equal(countChangedLines('', ''), 0, 'and two empty texts are no change');
  assert.equal(countChangedLines('', 'one line'), 1, 'and an empty text and a line are one line');
  assert.match(
    buildUnifiedDiff('a.ts', before, before),
    /\(no textual change\)/,
    'and the preview says so'
  );
});

/**
 * The change is found by the lines that stayed.
 *
 * So the rule is held by one place — and the count and the preview are
 * the same change.
 */
test('The change is found by the lines that stayed', () => {
  const source = fs.readFileSync(SANDBOX, 'utf8');

  assert.match(
    source,
    /function diffLines\(beforeLines: string\[\], afterLines: string\[\]\): DiffLine\[\] \{/,
    'there is one place the change is found'
  );
  assert.match(
    source,
    /lengths\[i\]\[j\] =/,
    'and it is found by the longest common subsequence'
  );
  assert.match(
    source,
    /const lines = diffLines\(before\.split\('\\n'\), after\.split\('\\n'\)\);/,
    'and both the count and the preview are made of it'
  );
});
