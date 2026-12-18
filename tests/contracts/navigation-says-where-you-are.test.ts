import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The navigation says where the person is, and it fits.
 *
 * Three faults, all of them seen by a person and not by a gate:
 *
 * The graph was a section of its own, and it was not named — so every
 * path that was not the dashboard, the settings, the profile or the
 * sign-in fell to the universe. So the button of the universe was
 * marked as the one that was active while the graph was open, and the
 * graph was the one of the two that was NOT marked.
 *
 * The header of the interface overflowed its viewport in the band of
 * the screens of a tablet — so the button of the operator was pushed
 * off the edge of the screen, and the person could not reach it.
 *
 * And the labels of the navigation were written in English while the
 * rest of the interface followed the language of the person — so a
 * person who chose Indonesian was shown a header in two languages.
 */

const CONTROLS = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'app',
  'world',
  'navigation',
  'FloatingWorldControls.tsx'
);
const LAYOUT_ENGINE = path.join(ROOT, 'packages', 'kernel', 'src', 'layoutEngine.ts');
const WEBHOOK_PANEL = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'control-plane',
  'ControlPlanePanels.tsx'
);

test('The graph is a section of the navigation of its own', () => {
  const source = fs.readFileSync(LAYOUT_ENGINE, 'utf8');

  // The graph is a section of its own — so it is named, and the
  // section of the universe is not the one that holds it.
  assert.match(
    source,
    /'graph'/,
    'the graph is a section of the navigation of its own'
  );
  assert.match(
    source,
    /pathname === '\/graph'/,
    'and the path of it is recognised'
  );
});

test('The button of the graph is the one that is marked on the graph', () => {
  const source = fs.readFileSync(CONTROLS, 'utf8');

  // The button of the graph is marked when the graph is the section
  // that is open — and not when the path happens to be the graph.
  assert.match(
    source,
    /activeSection === 'graph'/,
    'the button of the graph is marked when the graph is the section that is open'
  );

  // And the button of the universe is NOT marked at the same time —
  // because the graph used to fall to the universe, and both were
  // marked at once.
  assert.doesNotMatch(
    source,
    /aria-current=\{activeSection === 'universe' && pathname !== '\/graph'/,
    'the button of the universe is not marked with a special case for the graph — the section of it says it'
  );
});

test('The header of the interface fits in the band of the screens of a tablet', () => {
  const source = fs.readFileSync(CONTROLS, 'utf8');

  // The labels of the navigation are shown when there is room for them
  // — and the band of the screens of a tablet is not that room.
  //
  // They were always shown — so the header was wider than the screen,
  // and the button of the operator was pushed off the edge of it.
  //
  // Only the labels of the HEADER are counted here — the labels of the
  // menu of the operator are inside a menu that opens over the page,
  // and they have no room to run out of. So the header is the part
  // that is counted up to the menu of the operator.
  const header = source.slice(0, source.indexOf('userMenuOpen && currentUser'));
  const alwaysShown = header.match(/<span>\{t\('nav\.[a-zA-Z]+'\)\}<\/span>/g) ?? [];
  const hiddenWhenNarrow = header.match(
    /<span className="hidden lg:inline">\{t\('nav\.[a-zA-Z]+'\)\}<\/span>/g
  ) ?? [];

  assert.ok(
    hiddenWhenNarrow.length >= 4,
    `the labels of the navigation are hidden when there is not enough room for them — ${hiddenWhenNarrow.length} of them are`
  );
  assert.deepEqual(
    alwaysShown,
    [],
    'and no label of the header is always shown — the ones that are always shown are the ones that overflowed'
  );

  // And the name of the workspace is short in the same band — so the
  // cluster of the right fits.
  assert.match(
    source,
    /xl:hidden/,
    'the name of the workspace is short when there is not enough room for it'
  );
});

test('The labels of the navigation follow the language of the person', () => {
  const source = fs.readFileSync(CONTROLS, 'utf8');

  // The labels of the navigation were written in English — so a person
  // who chose Indonesian was shown a header in two languages.
  for (const key of [
    'nav.universe',
    'nav.graph',
    'nav.atlas',
    'nav.command',
    'nav.searchWorld',
    'nav.settings',
  ]) {
    assert.match(
      source,
      new RegExp(`t\\('${key}'\\)`),
      `the label of ${key} follows the language of the person`
    );
  }

  // And no label of the navigation is written down in English.
  assert.doesNotMatch(
    source,
    /label="(Universe|Graph|Atlas|Search|Settings)"/,
    'no label of the navigation is written down in English'
  );
  assert.doesNotMatch(
    source,
    /<span>Search World…<\/span>/,
    'and the button of the search follows the language of the person'
  );
});

test('The state of the workspace is asked again after the sign-in', () => {
  const source = fs.readFileSync(path.join(ROOT, 'apps', 'web', 'src', 'App.tsx'), 'utf8');

  // The payload of the start was refused before the sign-in — and it
  // holds the list of the workspaces. And it was not asked again — so
  // the picker of the workspace kept the one workspace of the fallback,
  // and the other workspace of the deployment could not be reached from
  // the browser at all.
  const signIn = /const signInPassword = useCallback\([\s\S]*?\n  \);/.exec(source);
  assert.ok(signIn, 'the sign-in is here');
  assert.match(
    signIn[0],
    /invalidateQueries\(\{ queryKey: craftQueryKeys\.bootstrap/,
    'the state of the workspace is asked again after the sign-in — so the picker holds every workspace'
  );

  // And the same after the registration of an account.
  const register = /const registerAccount = useCallback\([\s\S]*?\n  \);/.exec(source);
  assert.ok(register, 'the registration is here');
  assert.match(
    register[0],
    /invalidateQueries\(\{ queryKey: craftQueryKeys\.bootstrap/,
    'and the state of the workspace is asked again after the registration of an account'
  );
});

test('The interface says that the data plane could not be reached', () => {
  const source = fs.readFileSync(path.join(ROOT, 'apps', 'web', 'src', 'App.tsx'), 'utf8');

  // The state of the connection was only shown inside the drawer of the
  // system — and that drawer has to be opened on purpose. So a data
  // plane that was down left the interface looking whole and empty,
  // and the person was told nothing.
  assert.match(
    source,
    /bootstrapQuery\.isError/,
    'the state of the connection to the data plane is looked at'
  );
  assert.match(
    source,
    /The data plane could not be reached/,
    'and the person is told about it — not only inside a drawer that has to be opened on purpose'
  );
});

test('The panel of the webhooks says that it does not know, and not that there is none', () => {
  const source = fs.readFileSync(WEBHOOK_PANEL, 'utf8');

  // A refusal of the control plane was shown as "no subscribers
  // registered yet" — so the panel said a thing about the workspace
  // that it did not know. It said "none" where it should have said
  // "unknown".
  assert.match(
    source,
    /webhookUnreadable/,
    'the panel knows that the list could not be read'
  );
  assert.match(
    source,
    /it is unknown, and not empty/,
    'and it says so — the list is unknown, and not empty'
  );
  assert.match(
    source,
    /endpointsQuery\.error \?\? deliveriesQuery\.error/,
    'and the error of the query is what it reads'
  );
});
