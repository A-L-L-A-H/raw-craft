import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CraftLocale } from '@craft/ts-types';
import { CRAFT_I18N_CATALOGS, type CraftI18nCatalog } from './catalogs.ts';

export type I18nTranslationKey =
  | `common.${keyof CraftI18nCatalog['common']}`
  | `nav.${keyof CraftI18nCatalog['nav']}`
  | `table.${keyof CraftI18nCatalog['table']}`
  | `settings.${keyof CraftI18nCatalog['settings']}`
  | `observatory.${keyof CraftI18nCatalog['observatory']}`
  | `overview.${keyof CraftI18nCatalog['overview']}`;

export interface I18nContextValue {
  locale: CraftLocale;
  supportedLocales: readonly CraftLocale[];
  catalog: CraftI18nCatalog;
  setLocale: (next: CraftLocale) => void;
  t: (key: I18nTranslationKey | string, params?: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'craft.locale';

/**
 * The locale the browser remembers, if it lets us ask.
 *
 * The storage is not always there: a private window of Safari and a
 * browser with a policy that blocks it both throw a `SecurityError` when
 * it is asked. The read used to be made without a guard — so the
 * provider threw during the render, and the whole interface died with a
 * white screen instead of showing English.
 *
 * The pattern is the one of the theme package, so a blocked storage
 * costs the interface the remembered locale and nothing else.
 */
function readStoredLocale(): CraftLocale {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'en' || raw === 'id') return raw;
  } catch {
    // The storage is blocked — the locale of the workspace is English.
  }
  return 'en';
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_m, k: string) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}

export function resolveTranslation(
  locale: CraftLocale,
  key: string,
  params?: Record<string, string | number>
): string {
  const catalog = CRAFT_I18N_CATALOGS[locale] ?? CRAFT_I18N_CATALOGS.en;
  const fallbackCatalog = CRAFT_I18N_CATALOGS.en;
  const [section, prop] = key.split('.');
  if (section && prop) {
    const secObj = (catalog as unknown as Record<string, Record<string, string>>)[section];
    const fbObj = (fallbackCatalog as unknown as Record<string, Record<string, string>>)[section];
    const raw = secObj?.[prop] ?? fbObj?.[prop];
    if (typeof raw === 'string') {
      return interpolate(raw, params);
    }
  }
  return key;
}

const defaultValue: I18nContextValue = {
  locale: 'en',
  supportedLocales: ['en', 'id'],
  catalog: CRAFT_I18N_CATALOGS.en,
  setLocale: () => {},
  t: (key, params) => resolveTranslation('en', key, params),
};

const I18nContext = createContext<I18nContextValue>(defaultValue);

export function I18nProvider({
  initialLocale,
  onLocaleChange,
  children,
}: {
  initialLocale?: CraftLocale;
  onLocaleChange?: (next: CraftLocale) => void;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<CraftLocale>(() => {
    if (initialLocale === 'en' || initialLocale === 'id') return initialLocale;
    return readStoredLocale();
  });

  useEffect(() => {
    if (initialLocale === 'en' || initialLocale === 'id') {
      setLocaleState(initialLocale);
    }
  }, [initialLocale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback(
    (next: CraftLocale) => {
      setLocaleState(next);
      // The write is guarded too — a storage that is full, or that is
      // blocked, must not take the interface down with it.
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // The storage refused the write — the locale of the workspace is
        // still the one that was asked for.
      }
      onLocaleChange?.(next);
    },
    [onLocaleChange]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      supportedLocales: ['en', 'id'],
      catalog: CRAFT_I18N_CATALOGS[locale] ?? CRAFT_I18N_CATALOGS.en,
      setLocale,
      t: (key, params) => resolveTranslation(locale, key, params),
    }),
    [locale, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  return useContext(I18nContext);
}
