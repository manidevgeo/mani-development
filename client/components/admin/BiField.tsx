"use client";

import { useId } from "react";
import { cx } from "@/lib/format";
import { msg } from "@/i18n/admin";
import { useT } from "@/components/admin/i18n";

/** Shown under an empty English or Russian box: what the website shows instead. */
export const EN_FALLBACK_HINT = msg("Optional. Empty = Georgian text is shown.");
export const RU_FALLBACK_HINT = msg("Optional. Empty = English text is shown (or Georgian).");

type Lang = "ka" | "en" | "ru";

const LANGS: { lang: Lang; code: string; name: string; placeholder: string }[] = [
  { lang: "ka", code: "KA", name: msg("Georgian"), placeholder: "" },
  { lang: "en", code: "EN", name: msg("English"), placeholder: msg("Optional · empty shows the Georgian") },
  { lang: "ru", code: "RU", name: msg("Russian"), placeholder: msg("Optional · empty shows the English (or Georgian)") },
];

/**
 * One text field in the three site languages: Georgian (main language, usually required),
 * English and Russian (both optional; when empty the website falls back Russian → English →
 * Georgian). The name is kept from when there were two languages.
 *
 * Drawn as one labelled group with a full-width row per language (KA / EN / RU badge, the box,
 * a character count), so each box gets the whole width, the label and hint are said once, and
 * every language stays in view. Each box is still labelled "<label> · <language>" for screen
 * readers (and the e2e tests); a language's error is shown under the group, named by language.
 */
export function BiField({
  label,
  ka,
  en,
  ru,
  onKa,
  onEn,
  onRu,
  required,
  multiline,
  rows = 5,
  maxLength,
  errorKa,
  errorEn,
  errorRu,
  hint,
  placeholders,
  className,
}: {
  label: string;
  ka: string;
  en: string;
  ru: string;
  onKa: (v: string) => void;
  onEn: (v: string) => void;
  onRu: (v: string) => void;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  errorKa?: string;
  errorEn?: string;
  errorRu?: string;
  hint?: string;
  /** Each language's placeholder, as shown (not translated); replaces the "empty shows…" ones. */
  placeholders?: Partial<Record<Lang, string>>;
  className?: string;
}) {
  const t = useT();
  const id = useId();
  const values: Record<Lang, string> = { ka, en, ru };
  const setters: Record<Lang, (v: string) => void> = { ka: onKa, en: onEn, ru: onRu };
  const errors: Record<Lang, string | undefined> = { ka: errorKa, en: errorEn, ru: errorRu };
  const failing = LANGS.filter((l) => errors[l.lang]);
  // The translations are optional: rows after the first are a little shorter.
  const rowsFor = (lang: Lang) => (lang === "ka" ? rows : Math.max(2, rows - 1));

  return (
    <div role="group" aria-labelledby={`${id}-label`} className={cx("flex flex-col gap-1.5 sm:col-span-2", className)}>
      <p id={`${id}-label`} className="text-[0.82rem] font-medium text-ink-soft">
        {label}
        {required && (
          <span aria-hidden className="ml-0.5 text-muted">
            *
          </span>
        )}
      </p>
      <div
        className={cx(
          "divide-y divide-line border border-line-strong bg-card transition-[border-color] duration-200 focus-within:border-ink",
          failing.length > 0 && "border-danger focus-within:border-danger",
        )}
      >
        {LANGS.map(({ lang, code, name, placeholder }) => {
          const value = values[lang];
          const error = errors[lang];
          const boxId = `${id}-${lang}`;
          const near = maxLength ? value.length > maxLength * 0.85 : false;
          const common = {
            id: boxId,
            lang,
            value,
            placeholder: placeholders?.[lang] ?? (placeholder ? t(placeholder) : undefined),
            "aria-invalid": error ? true : undefined,
            "aria-describedby": error ? `${id}-errors` : hint ? `${id}-hint` : undefined,
            className:
              "min-w-0 flex-1 bg-transparent px-3 text-[0.95rem] text-ink placeholder:text-muted/80 focus:outline-none disabled:opacity-60",
          } as const;
          return (
            <div key={lang} className={cx("flex", multiline ? "items-stretch" : "items-center", error && "bg-danger/[0.04]")}>
              <div
                className={cx(
                  "relative flex w-12 shrink-0 justify-center self-stretch border-r border-line bg-paper-2/40 text-[0.72rem] font-semibold tracking-[0.06em] text-muted",
                  multiline ? "pt-3" : "items-center",
                  error && "text-danger",
                )}
              >
                <span aria-hidden>{code}</span>
                {/* The box's name is just "<label> · <language>"; the label covers the badge so a click focuses the box. */}
                <label htmlFor={boxId} className="absolute inset-0 cursor-text">
                  <span className="sr-only">{`${label} · ${t(name)}`}</span>
                </label>
              </div>
              {multiline ? (
                <textarea
                  {...common}
                  rows={rowsFor(lang)}
                  onChange={(e) => setters[lang](e.target.value)}
                  className={cx(common.className, "resize-y py-2.5 leading-relaxed")}
                />
              ) : (
                <input {...common} onChange={(e) => setters[lang](e.target.value)} className={cx(common.className, "h-11")} />
              )}
              {maxLength && (
                <span
                  aria-hidden
                  className={cx(
                    "shrink-0 px-3 text-[0.72rem] tabular-nums",
                    multiline && "self-end pb-2.5",
                    value.length > maxLength ? "text-danger" : near ? "text-warn" : "text-muted/70",
                    value.length === 0 && "invisible",
                  )}
                >
                  {value.length}/{maxLength}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {failing.length > 0 ? (
        <ul id={`${id}-errors`} role="alert" className="grid gap-0.5 text-[0.8rem] text-danger">
          {failing.map((l) => (
            <li key={l.lang}>
              <span className="font-medium">{t(l.name)}:</span> {errors[l.lang]}
            </li>
          ))}
        </ul>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.8rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
