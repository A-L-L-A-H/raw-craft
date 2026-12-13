import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB_SRC = path.join(ROOT, 'apps', 'web', 'src');

/**
 * The shared primitives have to be used.
 *
 * The shared package held a dozen controls that nothing reached, while the
 * application built its own beside them: a button of its own, a checkbox of
 * its own, a text area of its own, a tag of its own. Two implementations of
 * one control drift apart, and the one the application used was the one that
 * could not be fixed in one place.
 *
 * This gate holds the application to the shared ones.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const WEB_FILES = walk(WEB_SRC);

function webSources(): string {
  return WEB_FILES.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
}

test('The shared primitives the application needs are used', () => {
  const source = webSources();

  // Each of these had a local implementation in the application.
  for (const primitive of [
    'CraftIconButton',
    'CraftCheckbox',
    'CraftTextarea',
    'CraftCodeBlock',
    'CraftTag',
    'AgentAvatarGlyph',
  ]) {
    assert.ok(
      source.includes(primitive),
      `the application uses the shared '${primitive}' rather than one of its own`
    );
  }
});

test('The application does not build a control it already shares', () => {
  // A control of its own, beside the shared one, drifts from it.
  const controls = fs.readFileSync(
    path.join(WEB_SRC, 'app', 'world', 'navigation', 'FloatingWorldControls.tsx'),
    'utf8'
  );
  // The heads-up button is the shared one, so it does not build a button of
  // its own.
  const hudStart = controls.indexOf('function HudIconButton(');
  assert.ok(hudStart >= 0, 'the heads-up button exists');
  // The body of the function, up to the next one.
  const nextFunction = controls.indexOf('\nfunction ', hudStart + 1);
  const hudBody = controls.slice(hudStart, nextFunction > 0 ? nextFunction : undefined);
  assert.equal(
    /<button/.test(hudBody),
    false,
    'the heads-up button must not build a button of its own'
  );
  assert.ok(
    hudBody.includes('CraftIconButton'),
    'the heads-up button is the shared one'
  );

  // A text area of its own.
  const source = webSources();
  assert.equal(
    /<textarea/.test(source),
    false,
    'the application uses the shared text area rather than one of its own'
  );
});

test('The shared icon button carries what the heads-up display needs', () => {
  const primitive = fs.readFileSync(
    path.join(ROOT, 'packages', 'ui', 'src', 'CraftPrimitives.tsx'),
    'utf8'
  );

  // The shared button has to be able to show a count and to say whether it
  // is on, or it cannot replace the one the application had.
  assert.match(primitive, /badge\?: number/, 'the shared button carries a count');
  assert.match(primitive, /active\?: boolean/, 'the shared button says whether it is on');
  assert.match(primitive, /aria-pressed=\{active\}/, 'the state reaches the screen reader');
});
