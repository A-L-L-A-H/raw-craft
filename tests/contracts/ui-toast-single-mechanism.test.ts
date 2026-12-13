import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP_PATH = path.join(ROOT, 'apps', 'web', 'src', 'App.tsx');
const FEEDBACK_PATH = path.join(ROOT, 'packages', 'ui', 'src', 'FeedbackPrimitives.tsx');

/**
 * The operator is told things through one mechanism.
 *
 * The application installed the shared toast provider and then kept a second
 * toast of its own: its own state, its own timer and its own rendering of the
 * toast. Two mechanisms can disagree about what the operator was last told
 * and about when it disappears, and the one the application used was the one
 * nothing else could reach.
 */
test('The application uses the shared toast and keeps no second one', () => {
  const source = fs.readFileSync(APP_PATH, 'utf8');

  // The toast of the application is the one the shared package keeps.
  assert.match(
    source,
    /useCraftToast\(\)/,
    'the application asks the shared provider for its toast'
  );

  // It keeps no state of its own.
  assert.equal(
    /setToastMessage/.test(source),
    false,
    'the application must not set a toast of its own'
  );
  assert.equal(
    /toastMessage/.test(source),
    false,
    'the application must not read a toast of its own'
  );
  assert.equal(
    /const \[toastMessage/.test(source),
    false,
    'the application must not keep a toast of its own'
  );

  // It does not render the toast itself; the provider renders it.
  assert.equal(
    /<CraftToast\s/.test(source),
    false,
    'the provider renders the toast, not the application'
  );
});

test('The shared provider is the one that renders the toast', () => {
  const feedback = fs.readFileSync(FEEDBACK_PATH, 'utf8');

  // The provider draws the toast, so an application that renders it as well
  // shows two.
  assert.match(
    feedback,
    /<CraftToast message=\{message\}/,
    'the provider renders the toast it keeps'
  );
  assert.match(
    feedback,
    /export function useCraftToast\(\)/,
    'the provider offers the toast to the application'
  );
});
