"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { DEFAULT_LOCALE, isRtl, languageOptions, stripLocale, type AddedLanguage, type LanguageOption, type SiteLocale } from "./config";
import { createFormatters } from "./format";
import { createI18n } from "./instance";
import type { UIResources } from "./resources";

type LocaleContextValue = { locale: SiteLocale; languages: LanguageOption[] };

const LocaleContext = createContext<LocaleContextValue | null>(null);

/**
 * Client-side i18n. The root layout passes only the active language's resources, so the
 * other language is never shipped to the browser. Switching language re-renders the root
 * layout with the new locale, which creates a fresh instance here.
 */
export function I18nProvider({
  locale,
  resources,
  added = [],
  children,
}: {
  locale: SiteLocale;
  resources: UIResources;
  /** The languages the admin added and switched on (the language menu lists them after KA, EN, RU). */
  added?: readonly AddedLanguage[];
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18n(locale, resources), [locale, resources]);
  const value = useMemo(() => ({ locale, languages: languageOptions(added) }), [locale, added]);
  return (
    <I18nextProvider i18n={i18n}>
      <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
    </I18nextProvider>
  );
}

function useLocaleContext() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used inside <I18nProvider>");
  return ctx;
}

export function useLocale(): SiteLocale {
  return useLocaleContext().locale;
}

/** Whether the page is laid out right to left (Hebrew, Arabic…): for what CSS can't mirror by itself. */
export function useIsRtl(): boolean {
  const ctx = useContext(LocaleContext);
  return isRtl(ctx?.locale ?? DEFAULT_LOCALE);
}

/** Every language the visitor can switch to, in the menu's order. */
export function useLanguages(): LanguageOption[] {
  return useLocaleContext().languages;
}

/** The current address without its language prefix ("/ka/projects" → "/projects"). */
export function useLocalePath(pathname: string): string {
  const ctx = useContext(LocaleContext);
  return stripLocale(pathname, ctx?.locale ?? DEFAULT_LOCALE);
}

export function useFormatters() {
  const { t } = useTranslation("common");
  return useMemo(() => createFormatters(t), [t]);
}

export { useTranslation };
