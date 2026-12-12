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
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    }
    return 'en';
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
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, next);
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
