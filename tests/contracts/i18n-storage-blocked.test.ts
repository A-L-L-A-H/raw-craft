import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  I18nProvider,
  useTranslation,
  type I18nContextValue,
} from '../../packages/ts-addon-i18n/src/react.tsx';

/**
 * A blocked storage does not take the interface down.
 *
 * The provider read the locale of the browser straight out of the
 * storage, with no guard — and a storage that is blocked (a private
 * window of Safari, a browser with a policy that forbids it) throws a
 * `SecurityError` when it is asked. The provider therefore threw DURING
 * the render, so the whole interface died with a white screen instead
 * of showing English.
 *
 * The write had the same shape — a storage that is full, or that is
 * blocked, threw inside the callback and took React down with it.
 *
 * The theme package and the sound package guard both of their calls
 * already. So the gate runs the provider against a storage that throws,
 * and asks for the two things that matter: the interface still renders,
 * and the change of the locale does not throw.
 */

/** The error a browser throws when the storage is blocked. */
function securityError(): Error {
  const error = new Error(
    'The operation is insecure.'
  );
  error.name = 'SecurityError';
  return error;
}

/**
 * A storage that refuses everything, the way a blocked one does.
 */
function blockedStorage(): Storage {
  return {
    get length(): number {
      throw securityError();
    },
    clear(): void {
      throw securityError();
    },
    getItem(): string | null {
      throw securityError();
    },
    key(): string | null {
      throw securityError();
    },
    removeItem(): void {
      throw securityError();
    },
    setItem(): void {
      throw securityError();
    },
  } as unknown as Storage;
}

/**
 * A storage that holds the locale of the browser.
 */
function workingStorage(initial: string | null = null): Storage {
  const held = new Map<string, string>();
  if (initial !== null) held.set('craft.locale', initial);
  return {
    get length(): number {
      return held.size;
    },
    clear(): void {
      held.clear();
    },
    getItem(key: string): string | null {
      return held.get(key) ?? null;
    },
    key(index: number): string | null {
      return [...held.keys()][index] ?? null;
    },
    removeItem(key: string): void {
      held.delete(key);
    },
    setItem(key: string, value: string): void {
      held.set(key, value);
    },
  } as unknown as Storage;
}

/**
 * Puts a storage in place of the one of the browser, and gives it back
 * afterwards — so a gate that leans on the state of another one is not
 * leaning on it.
 */
function withStorage(storage: Storage, run: () => void): void {
  const globals = globalThis as Record<string, unknown>;
  const hadWindow = 'window' in globals;
  const before = globals.window;
  const hadDocument = 'document' in globals;
  const documentBefore = globals.document;

  globals.window = { localStorage: storage };
  // The provider sets the language of the document — so a document has
  // to be there for the render to be the render of a browser.
  globals.document = {
    documentElement: { lang: '' },
  };

  try {
    run();
  } finally {
    if (hadWindow) globals.window = before;
    else delete globals.window;
    if (hadDocument) globals.document = documentBefore;
    else delete globals.document;
  }
}

/**
 * Renders the provider and hands back what the interface saw.
 */
function renderProvider(): {
  html: string;
  value: I18nContextValue;
} {
  const seen: I18nContextValue[] = [];

  function Probe(): React.ReactElement {
    seen.push(useTranslation());
    return React.createElement('span', null, 'the interface is alive');
  }

  const html = renderToStaticMarkup(
    React.createElement(I18nProvider, null, React.createElement(Probe))
  );

  assert.equal(seen.length, 1, 'the interface read the locale of the provider');
  return { html, value: seen[0] };
}

/**
 * The interface renders when the storage is blocked.
 *
 * The read is what threw before — so the render is what died, and the
 * whole interface went with it.
 */
test('The interface renders when the storage is blocked', () => {
  withStorage(blockedStorage(), () => {
    let html = '';
    let value: I18nContextValue | undefined;

    assert.doesNotThrow(() => {
      const rendered = renderProvider();
      html = rendered.html;
      value = rendered.value;
    }, 'a blocked storage does not throw during the render');

    assert.match(
      html,
      /the interface is alive/,
      'the interface is rendered, not a white screen'
    );
    assert.equal(
      value?.locale,
      'en',
      'and the locale of the workspace is English'
    );
    assert.equal(
      value?.t('common.save'),
      'Save',
      'and the text of the interface is the English one'
    );
  });
});

/**
 * The change of the locale does not throw when the storage is blocked.
 *
 * The write threw inside the callback — so a full storage, or a blocked
 * one, took React down with it.
 */
test('The change of the locale does not throw when the storage is blocked', () => {
  withStorage(blockedStorage(), () => {
    const { value } = renderProvider();

    assert.doesNotThrow(() => {
      value.setLocale('id');
    }, 'a blocked storage does not throw when the locale is changed');
  });
});

/**
 * The storage that works still remembers the locale.
 *
 * The guard must not cost the interface the locale of the browser — so
 * a storage that holds one is still read, and a locale that is written
 * is still written.
 */
test('The storage that works still remembers the locale', () => {
  const storage = workingStorage('id');

  withStorage(storage, () => {
    const { value } = renderProvider();

    assert.equal(
      value.locale,
      'id',
      'the locale of the browser is read when the storage lets it be read'
    );

    value.setLocale('en');
    assert.equal(
      storage.getItem('craft.locale'),
      'en',
      'and the locale that is written is written'
    );
  });
});

/**
 * The provider of a locale that is given survives a blocked storage too.
 *
 * The locale that is passed in is the one of the workspace — so the
 * storage is not the one that decides it, and a storage that throws
 * cannot take the render down with it.
 */
test('The provider of a locale that is given survives a blocked storage', () => {
  withStorage(blockedStorage(), () => {
    const seen: I18nContextValue[] = [];
    function Probe(): React.ReactElement {
      seen.push(useTranslation());
      return React.createElement('span', null, 'the interface is alive');
    }

    let html = '';
    assert.doesNotThrow(() => {
      html = renderToStaticMarkup(
        React.createElement(
          I18nProvider,
          { initialLocale: 'id' },
          React.createElement(Probe)
        )
      );
    }, 'a blocked storage does not throw during the render');

    assert.match(html, /the interface is alive/, 'the interface is rendered');
    assert.equal(
      seen[0]?.locale,
      'id',
      'and the locale of the workspace is the one given'
    );
  });
});
