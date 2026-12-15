"use client";

import { Fragment, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useStoredPref } from "@/hooks/useStoredPref";
import {
  ADMIN_LOCALES,
  DEFAULT_ADMIN_LOCALE,
  isAdminLocale,
  translate,
  translatorFor,
  type AdminLocale,
  type Dictionary,
  type Translate,
  type Vars,
} from "@/i18n/admin";
import { setMessageTranslator } from "@/lib/api";
import { cx } from "@/lib/format";

// The admin panel's language: per browser, like the theme. Not the website's language: an admin may
// work in Georgian while editing the English website. See i18n/admin/index.ts.
const PREF_KEY = "mani:admin-locale";

export function useAdminLocale(): [AdminLocale, (next: AdminLocale) => void] {
  const [stored, set] = useStoredPref(PREF_KEY, DEFAULT_ADMIN_LOCALE);
  const locale = isAdminLocale(stored) ? stored : DEFAULT_ADMIN_LOCALE;
  return [locale, (next) => { load(next); set(next); }];
}

// ─── The translations, fetched only for the language an admin picked ───
// Some admin pieces are part of the public site's code (the dialog, the in-place editor's text
// fields), so the translations are never bundled: a visitor downloads none of them.

const dictionaries: Partial<Record<AdminLocale, Dictionary>> = {};
const listeners = new Set<() => void>();

function load(locale: AdminLocale) {
  if (locale === "en" || dictionaries[locale]) return;
  const loading = locale === "ka" ? import("@/i18n/admin/ka") : import("@/i18n/admin/ru");
  loading.then(
    (m) => {
      dictionaries[locale] = m.default;
      listeners.forEach((l) => l());
    },
    () => {
      /* offline or a new deploy mid-session: the admin stays in English until the next load */
    },
  );
}

function storedLocale(): AdminLocale {
  try {
    const stored = localStorage.getItem(PREF_KEY);
    return isAdminLocale(stored) ? stored : DEFAULT_ADMIN_LOCALE;
  } catch {
    return DEFAULT_ADMIN_LOCALE; // storage unavailable
  }
}

/**
 * Translates now, outside rendering: for code that runs later, in an effect or a callback whose
 * dependencies shouldn't include the translator (a request that must not repeat on a language switch).
 */
export function tNow(text: string, vars?: Vars): string {
  const locale = storedLocale();
  return translate(locale, dictionaries[locale], text, vars);
}

if (typeof window !== "undefined") {
  // Start at once, before the first admin screen renders, so it rarely shows in English first.
  load(storedLocale());
  // Error messages (lib/api.ts, and the server's) in the admin's language at the moment they occur.
  setMessageTranslator(tNow);
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

/** The admin's translator: `const t = useT();` then `t("Save")`, `t("{count} photos", { count })`. */
export function useT(): Translate {
  const [locale] = useAdminLocale();
  // Until its translations arrive (a moment, once per visit), the admin shows in English.
  const dictionary = useSyncExternalStore(subscribe, () => dictionaries[locale], () => undefined);
  useEffect(() => load(locale), [locale]);
  return useMemo(() => translatorFor(locale, dictionary), [locale, dictionary]);
}

/**
 * A translated sentence with elements in it (a link, a name in bold): `text` is t("…") with the
 * {placeholders} left in, and each is drawn from `values`. Keeps the sentence whole, so a language
 * can put the link or the name where its word order needs it.
 */
export function TextWith({ text, values }: { text: string; values: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((part, i) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        return <Fragment key={i}>{name && name in values ? values[name] : part}</Fragment>;
      })}
    </>
  );
}

/** The tab title as Next.js set it (English), and as it was last shown translated. */
const titles = { english: "", shown: "" };

/** The admin area's root: marks its texts with their language (screen readers, Georgian type). */
export function AdminLangRoot({ className, children }: { className?: string; children: ReactNode }) {
  const [locale] = useAdminLocale();
  const t = useT();
  // Held invisible (not English for a moment) until the chosen language's texts arrive, at most 2 s.
  const loaded = useSyncExternalStore(subscribe, () => locale === "en" || !!dictionaries[locale], () => true);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (loaded) return;
    const timer = setTimeout(() => setWaited(true), 2000);
    return () => clearTimeout(timer);
  }, [loaded]);
  // The browser tab's title comes from each page's metadata, in English ("Services · MANI DEVELOPMENT
  // Admin"); each part is translated whenever Next.js sets it, and again on a language switch.
  useEffect(() => {
    const translateTitle = () => {
      if (document.title !== titles.shown) titles.english = document.title; // Next.js set a new one
      const translated = titles.english.split(" · ").map((part) => t(part)).join(" · ");
      titles.shown = translated;
      if (document.title !== translated) document.title = translated;
    };
    translateTitle();
    const observer = new MutationObserver(translateTitle);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [t]);
  return (
    <div lang={locale} dir="ltr" className={className} style={loaded || waited ? undefined : { visibility: "hidden" }}>
      {children}
    </div>
  );
}

/** KA · RU · EN, for the admin's header and sign-in screens. */
export function AdminLanguageSwitcher({ className }: { className?: string }) {
  const [locale, setLocale] = useAdminLocale();
  const t = useT();
  return (
    <div role="group" aria-label={t("Admin panel language")} className={cx("inline-flex gap-0.5", className)}>
      {ADMIN_LOCALES.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          title={l.native}
          aria-label={l.native}
          aria-pressed={locale === l.code}
          onClick={() => setLocale(l.code)}
          className={cx(
            "h-8 min-w-9 rounded px-2 text-[0.78rem] font-medium tracking-[0.04em] transition-colors",
            locale === l.code ? "bg-ink text-paper" : "text-muted hover:bg-paper-2 hover:text-ink",
          )}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
