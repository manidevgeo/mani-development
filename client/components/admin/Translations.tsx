"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useT } from "@/components/admin/i18n";
import { msg, type Translate } from "@/i18n/admin";
import { api } from "@/lib/api";
import { TranslationDrafts, baseText, type BaseLocale, type BuiltInTexts, type EditorLanguage, type LookupItem, type TextValue, type TranslationApi } from "@/lib/translation-drafts";

/**
 * The website's added languages (Hebrew…) in the admin's forms, beside Georgian, English and Russian:
 * lib/translation-drafts.ts holds one form's translations, and the shared language fields (BiField,
 * BiRichField) show a row for each language inside <Translations>. A form needs three lines:
 *
 *   const drafts = useTranslationDrafts();          // `drafts.dirty` counts as an unsaved change
 *   await drafts.save(body);                        // before its own save
 *   return <Translations drafts={drafts}>…</Translations>;
 */

/** The languages change rarely: asked for once per visit (again after a failure). */
let languages: Promise<EditorLanguage[]> | null = null;
/** Admin › Languages changed them. */
export const forgetEditorLanguages = () => {
  languages = null;
};

const server: TranslationApi = {
  languages: () => {
    languages ??= api<{ items: EditorLanguage[] }>("/api/admin/translations").then((r) => r.items);
    languages.catch(forgetEditorLanguages);
    return languages;
  },
  lookup: async (sources) => (await api<{ items: LookupItem[] }>("/api/admin/translations/lookup", { method: "POST", body: { sources } })).items,
  save: async (items) => void (await api("/api/admin/translations", { method: "PUT", body: { items } })),
};

/** One form's translations; the form re-renders as they load and change. */
export function useTranslationDrafts(): TranslationDrafts {
  const [drafts] = useState(() => new TranslationDrafts(server));
  useEffect(() => void drafts.start(), [drafts]);
  useSyncExternalStore(drafts.subscribe, drafts.getVersion, drafts.getVersion);
  return drafts;
}

const DraftsContext = createContext<TranslationDrafts | null>(null);

export function Translations({ drafts, children }: { drafts: TranslationDrafts; children: ReactNode }) {
  return <DraftsContext.Provider value={drafts}>{children}</DraftsContext.Provider>;
}

/** The form's translations, for the editors that show one language at a time. */
export const useDrafts = () => useContext(DraftsContext);

const never = () => () => {};
const zero = () => 0;

const NAMES: Record<string, string> = { he: msg("Hebrew") };
/** A language's name in the admin's language, where it is known; else its own name. */
export const languageName = (l: EditorLanguage, t: Translate) => (NAMES[l.code] ? t(NAMES[l.code]!) : l.nativeName);

const EMPTY: Record<BaseLocale, string> = {
  ka: msg("Optional · empty shows the Georgian"),
  en: msg("Optional · empty shows the English (or Georgian)"),
  ru: msg("Optional · empty shows the Russian (or English)"),
};

export type TranslationRow<T> = {
  language: EditorLanguage;
  name: string;
  value: T | null;
  onChange: (value: T | null) => void;
  /** Why nothing can be written: there is no text to translate yet, or it is the same in every language. */
  locked: string | null;
  placeholder: string;
  /** Changes when the shown value was loaded, for editors that read their value once. */
  loaded: boolean;
};

/**
 * One text's rows in the added languages, and its built-in languages' setters wrapped so that a
 * reworded base text keeps its translations. `lines`: one item per line, each translated on its own.
 * `exact`: an empty text has no fallback (the website shows its own wording).
 */
export function useTranslationRows<T extends TextValue>(
  texts: BuiltInTexts<T | null>,
  { lines = false, exact = false, whenEmpty }: { lines?: boolean; exact?: boolean; whenEmpty?: string } = {},
): { rows: TranslationRow<T>[]; changing: (locale: BaseLocale, value: T | null) => void } {
  const t = useT();
  const drafts = useContext(DraftsContext);
  useSyncExternalStore(drafts?.subscribe ?? never, drafts?.getVersion ?? zero, zero);
  /** The last base text of each language that wasn't empty: emptying a box and writing anew is a rewording too. */
  const last = useRef(new Map<string, T>());

  const languageList = drafts?.languages ?? [];
  const bases = languageList.map((l) => baseText(l.baseLocale, texts, exact));
  const wanted = JSON.stringify(bases);
  useEffect(() => {
    if (!drafts) return;
    const release = (JSON.parse(wanted) as (T | null)[]).filter((b): b is T => b !== null).map((b) => drafts.request(b, lines));
    return () => release.forEach((r) => r());
  }, [drafts, wanted, lines]);

  const rows = languageList.map((language, i): TranslationRow<T> => {
    const base = bases[i]!;
    const fixed = base !== null && !lines && drafts!.isFixed(base);
    return {
      language,
      name: languageName(language, t),
      value: base === null || fixed ? null : ((lines ? drafts!.getLines(language.code, base as string) : drafts!.get(language.code, base)) as T | null),
      onChange: (value) => {
        if (base === null) return;
        if (lines) drafts!.setLines(language.code, base as string, (value as string | null) ?? "");
        else drafts!.set(language.code, base, value);
      },
      locked:
        base === null
          ? (whenEmpty ?? (exact ? t("Empty: the website's standard text") : t("Write the text in Georgian or English first")))
          : fixed
            ? t("The same in every language")
            : null,
      placeholder: t(EMPTY[language.baseLocale]),
      loaded: base !== null && !lines && drafts!.isLoaded(base),
    };
  });

  const changing = (locale: BaseLocale, value: T | null) => {
    if (!drafts) return;
    for (const { code, baseLocale } of drafts.languages) {
      const from = baseText(baseLocale, texts, exact);
      const to = baseText(baseLocale, { ...texts, [locale]: value }, exact);
      if (from !== null) last.current.set(code, from);
      const before = from ?? last.current.get(code);
      if (before === undefined || to === null) continue;
      if (lines) drafts.renameLines(code, before as string, to as string);
      else drafts.rename(code, before, to);
    }
  };

  return { rows, changing };
}
