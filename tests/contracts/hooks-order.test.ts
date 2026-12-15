import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB_SRC = path.join(ROOT, 'apps', 'web', 'src');
const BLOCKS_SRC = path.join(ROOT, 'packages', 'blocks', 'src');

/**
 * Every file of the interface is read.
 */
function sourceFiles(): Array<{ path: string; source: string }> {
  const files: Array<{ path: string; source: string }> = [];
  for (const root of [WEB_SRC, BLOCKS_SRC]) {
    const walk = (dir: string): void => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name)) {
          files.push({ path: path.relative(ROOT, full), source: fs.readFileSync(full, 'utf8') });
        }
      }
    };
    walk(root);
  }
  return files;
}

/**
 * The hooks that are called inside the body of an effect.
 *
 * The body of an effect is found by its braces: the effect begins with
 * "useEffect(" and its body ends at the brace that closes it.
 */
function hooksInsideEffects(source: string): Array<{ line: number; text: string }> {
  const offenders: Array<{ line: number; text: string }> = [];
  const lines = source.split('\n');

  for (const [index, line] of lines.entries()) {
    if (!/\buseEffect\s*\(/.test(line)) continue;

    // The body of the effect is the part that is inside the braces of
    // the effect. The braces of the line of the effect are counted
    // first, so the depth of the body starts at one — and the body ends
    // where the depth falls back to it.
    let depth = 0;
    for (const char of line) {
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
    }
    const depthOfTheBody = depth;

    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const text = lines[cursor];
      for (const char of text) {
        if (char === '{') {
          depth += 1;
        } else if (char === '}') {
          depth -= 1;
        }
      }
      // The body has ended, so the lines that follow are not the effect.
      if (depth < depthOfTheBody) break;

      const trimmed = text.trim();
      // The name of the effect is not a hook of its own.
      if (/\buseEffect\b/.test(trimmed)) continue;
      // A hook that is called in the body of the effect.
      if (/(^|[^\w.])(React\.)?use[A-Z]\w*\s*(<[^>]*>)?\s*\(/.test(trimmed)) {
        offenders.push({ line: cursor + 1, text: trimmed });
      }
    }
  }
  return offenders;
}

/**
 * A hook is called in the body of a component, and not inside an effect.
 *
 * The rules of the hooks are the rules of the framework: a hook is
 * called while the component renders. A hook that is called inside an
 * effect is called while the component is committed instead — so the
 * chain of the hooks of the component changes, and React throws
 * "Rendered more hooks than during the previous render" the next time
 * the component renders.
 *
 * The cursor of the changes of the client was made inside an effect — so
 * it was made after the effect had already been given the cursor to
 * send, and it was made anew every time the effect ran. So the cursor
 * was never held: the stream always began from the beginning, and a
 * change that had been made while the client was away was never sent
 * to it.
 */
test('A hook is called in the body of a component, and not inside an effect', () => {
  const offenders: string[] = [];

  for (const file of sourceFiles()) {
    for (const offender of hooksInsideEffects(file.source)) {
      offenders.push(`${file.path}:${offender.line} — ${offender.text}`);
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `a hook is called in the body of a component: ${offenders.join(' | ')}`
  );
});
