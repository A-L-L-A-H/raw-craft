import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const WEB_SRC = path.join(ROOT, 'apps', 'web', 'src');

function walk(dir: string, exts = /\.(ts|tsx)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, exts));
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * A node inside an SVG that answers a click but cannot be focused is only
 * reachable with a pointer. Every such node has to carry the role, the tab
 * stop and the label that make it a button for everyone.
 */
test('Every clickable SVG node in the web app is reachable with the keyboard', () => {
  const offenders: string[] = [];

  for (const file of walk(WEB_SRC)) {
    if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
    const source = fs.readFileSync(file, 'utf8');

    // A `g` element that carries a click handler. The opening tag is matched
    // on its own so a `g` inside a string or an expression is not picked up.
    const groupRe = /<g\s+([^<>]*?)>/g;
    let match: RegExpExecArray | null;
    while ((match = groupRe.exec(source)) !== null) {
      const attributes = match[1];
      if (!/onClick\s*=/.test(attributes)) continue;

      const missing: string[] = [];
      if (!/role\s*=\s*["']button["']/.test(attributes)) missing.push('role="button"');
      if (!/tabIndex\s*=/.test(attributes)) missing.push('tabIndex');
      if (!/aria-label\s*=/.test(attributes)) missing.push('aria-label');
      if (!/onKeyDown\s*=/.test(attributes)) missing.push('onKeyDown');

      if (missing.length > 0) {
        offenders.push(
          `${path.relative(ROOT, file)}: a clickable <g> is missing ${missing.join(', ')}`
        );
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `every clickable SVG node must be reachable with the keyboard:\n${offenders.join('\n')}`
  );
});

test('The shared accessible node answers Enter and Space', () => {
  const helper = fs.readFileSync(
    path.join(ROOT, 'packages', 'ui', 'src', 'AccessibleSvgNode.tsx'),
    'utf8'
  );

  assert.match(helper, /role="button"/, 'the node must expose the button role');
  assert.match(helper, /tabIndex=\{0\}/, 'the node must be focusable');
  assert.match(helper, /aria-label=\{label\}/, 'the node must carry a label');
  assert.match(
    helper,
    /event\.key === 'Enter' \|\| event\.key === ' '/,
    'the node must answer Enter and Space'
  );
});
