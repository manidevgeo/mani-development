"use client";

// Texts of the built-in section types edited in place. The website's own renderers draw the
// section; given a TextEditing (`ed`), they put an editable field where each text goes. A text is
// named by its path in what the website draws ("title", "items.2.body", "primary.label"), and
// lib/text-editing.ts turns that into the editor field for the language being edited.
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Section } from "@/components/admin/PageSections";
import { InlineRichText } from "@/components/admin/RichTextEditor";
import type { Locale } from "@/i18n/config";
import type { RichTextDoc } from "@/lib/api";
import { isEmptyDoc } from "@/lib/richtext";
import { toKeyPath } from "@/lib/section-elements";
import { CHROME_STYLE, boxProps, docStyle, textStyle, type BoxKind, type BoxProps, type ElementStyle } from "@/lib/style";
import { addedPath } from "@/lib/box-images";
import { fieldKey, getField, setField, type FieldPath } from "@/lib/text-editing";
import { useAddedLanguage } from "./AddedLanguage";
import { InlineText } from "./InlineText";
import { useT } from "@/components/admin/i18n";
import { msg, type Translate } from "@/i18n/admin";

export const LANG_NAME: Record<Locale, string> = { ka: msg("Georgian"), en: msg("English"), ru: msg("Russian") };

export type TextOpts = {
  /** What the text is, e.g. "Title"; the language is added. */
  label: string;
  /** Shown while the text is empty in every language; defaults to the label. */
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  className?: string;
  /** The placeholder is the website's own wording, shown to visitors while the text is empty. */
  solid?: boolean;
};

export type TextEditing = {
  /** An editable plain text in place of the text at `path`. */
  text(path: FieldPath, opts: TextOpts): ReactNode;
  /** An editable rich text in place of the document at `path`. */
  doc(path: FieldPath, opts: { label: string; className?: string }): ReactNode;
  /** Props that make the container at `path` selectable, with its own background. `label` is English. */
  box(path: FieldPath, label: string, style?: CSSProperties, kind?: BoxKind): BoxProps;
  /** Marks that make a photo added to the container at `path` selectable. */
  addedMarks(path: FieldPath, index: number): Record<string, string>;
  /** The look of the element at `path`. */
  look(path: FieldPath): ElementStyle | undefined;
  /** Marks that make the icon or photo at `path` selectable. `name`: the icon shown now. */
  iconMarks(path: FieldPath, name: string): Record<string, string>;
  photoMarks(path: FieldPath): Record<string, string>;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * In-place editing for one section in one language. `update` merges a patch into the section, as
 * the live editor's other fields do; only the top-level field that changed is sent. `added`: the
 * added language being edited, in place of English (AddedLanguage.tsx).
 */
export function makeTextEditing(section: Section, lang: Locale, update: (patch: Partial<Section>) => unknown, t: Translate, added: { code: string; name: string } | null = null): TextEditing {
  const who = added?.name ?? t(LANG_NAME[lang]);
  const set = (path: FieldPath, value: unknown) => {
    const top = fieldKey(path, lang)[0]!;
    const next = setField(section, path, lang, value) as unknown as Record<string, unknown>;
    return update({ [top]: next[top] } as Partial<Section>);
  };
  // Items are drawn by position: their keys go into the reset key, so an item moved or removed in
  // the side panel never keeps the text of the one that was there before.
  const itemKeys = (path: FieldPath) => {
    const parts = path.split(".");
    const keys: string[] = [];
    let at: unknown = section;
    for (const part of parts) {
      if (typeof at !== "object" || at === null) break;
      at = (at as Record<string, unknown>)[part];
      if (typeof at === "object" && at !== null && "key" in at) keys.push(String((at as { key: unknown }).key));
    }
    return keys.join(".");
  };
  // A look is kept by the item's key, so it stays with the item (lib/section-elements.ts).
  const place = (path: FieldPath) => toKeyPath(section, path) ?? path;
  const lookOf = (path: FieldPath): ElementStyle | undefined => section.style.elements?.[place(path)];
  const resetKey = (path: FieldPath) => `${section.key}-${added?.code ?? lang}-${path}-${itemKeys(path)}`;

  return {
    text(path, { label, placeholder, multiline, maxLength, className, solid }) {
      // The sections name their fields in English (components/sections); shown in the admin's language.
      // The website's own wording is already in the language being edited.
      const hint = solid && placeholder ? placeholder : t(placeholder ?? label);
      const ka = str(getField(section, path, "ka"));
      const en = str(getField(section, path, "en"));
      // For English, an empty field shows the Georgian text as a hint (that's what visitors would
      // see); for Russian, the English text (or the Georgian one).
      const ph = lang === "ka" ? hint : lang === "en" ? ka || hint : en || ka || hint;
      return (
        <EditableText
          value={str(getField(section, path, lang))}
          onChange={(v) => set(path, v)}
          placeholder={ph}
          label={`${t(label)} (${who})`}
          multiline={multiline}
          maxLength={maxLength}
          className={className}
          solid={solid && ph === hint}
          lang={lang}
          resetKey={resetKey(path)}
          style={textStyle(lookOf(path))}
          scope={section.key}
          path={place(path)}
        />
      );
    },
    doc(path, { label, className }) {
      const value = (getField(section, path, lang) ?? null) as RichTextDoc | null;
      return (
        <EditableDoc
          value={value}
          onChange={(d) => set(path, d)}
          kaEmpty={!getField(section, path, "ka")}
          label={label}
          className={className}
          lang={lang}
          resetKey={resetKey(path)}
          look={lookOf(path)}
          scope={section.key}
          path={place(path)}
        />
      );
    },
    box(path, label, style, kind) {
      return {
        ...boxProps(lookOf(path), style, kind),
        "data-ed-scope": section.key,
        "data-ed-box": place(path),
        "data-ed-label": label,
        "data-ed-kind": kind ?? "container",
      };
    },
    addedMarks: (path, index) => ({ "data-ed-scope": section.key, "data-ed-added": addedPath(place(path), index) }),
    look: lookOf,
    iconMarks: (path, name) => ({ "data-ed-scope": section.key, "data-ed-icon": place(path), "data-ed-shown": name }),
    photoMarks: (path) => ({ "data-ed-scope": section.key, "data-ed-image": place(path) }),
  };
}

/**
 * Remembers the last text typed here. When the value changes some other way (the side panel), the
 * field is reset to show it; while typing, it is left alone so the caret never jumps.
 */
function useOutsideChanges<T>(value: T) {
  const [typed, setTyped] = useState(value);
  const [outside, setOutside] = useState(0);
  if (value !== typed) {
    setTyped(value);
    setOutside((n) => n + 1);
  }
  return { outside, typed: setTyped };
}

export function EditableText({ value, onChange, resetKey, ...rest }: Omit<Parameters<typeof InlineText>[0], "as"> & { resetKey: string }) {
  const { outside, typed } = useOutsideChanges(value);
  return (
    <InlineText
      {...rest}
      value={value}
      resetKey={`${resetKey}-${outside}`}
      onChange={(v) => {
        const kept = onChange(v);
        if (kept !== false) typed(v);
        return kept;
      }}
    />
  );
}

function EditableDoc({
  value,
  onChange,
  resetKey,
  ...rest
}: {
  value: RichTextDoc | null;
  onChange: (d: RichTextDoc | null) => unknown;
  resetKey: string;
  lang: Locale;
  kaEmpty: boolean;
  label: string;
  className?: string;
  look?: ElementStyle;
  scope?: string;
  path?: string;
}) {
  const { outside, typed } = useOutsideChanges(value);
  return (
    <RichField
      key={`${resetKey}-${outside}`}
      {...rest}
      value={value}
      onChange={(d) => {
        typed(d);
        onChange(d);
      }}
    />
  );
}

/** Rich text in place, with a note when English or Russian is empty (visitors then see the fallback text). */
export function RichField({
  value,
  onChange,
  lang,
  kaEmpty,
  label = msg("Text"),
  className,
  look,
  scope,
  path,
}: {
  value: RichTextDoc | null;
  onChange: (d: RichTextDoc | null) => unknown;
  lang: Locale;
  kaEmpty: boolean;
  label?: string;
  className?: string;
  look?: ElementStyle;
  /** Names the text for the selection bar. */
  scope?: string;
  path?: string;
}) {
  const t = useT();
  const added = useAddedLanguage();
  const empty = !value || isEmptyDoc(value);
  if (added && kaEmpty) {
    return (
      <p style={CHROME_STYLE} className="inline-block rounded-full bg-paper-2 px-3 py-1 text-[0.75rem] text-muted">
        {t("Write the text in Georgian or English first")}
      </p>
    );
  }
  return (
    <div data-ed-scope={scope} data-ed-doc={path} className="doc-style" style={docStyle(look)}>
      {lang !== "ka" && empty && (
        <p style={CHROME_STYLE} className="mb-2 inline-block rounded-full bg-paper-2 px-3 py-1 text-[0.75rem] text-muted">
          {added ? t("Not translated: visitors see the original text") : lang === "ru" ? t("Empty = English text is shown (or Georgian).") : kaEmpty ? t("Empty in both languages") : t("English is empty: visitors see the Georgian text")}
        </p>
      )}
      <InlineRichText value={value} onChange={onChange} lang={added?.code ?? lang} label={`${t(label)} (${added?.name ?? t(LANG_NAME[lang])})`} className={className} />
    </div>
  );
}
