"use client";

import { useState } from "react";
import { useT } from "@/components/admin/i18n";
import { msg } from "@/i18n/admin";
import { cx } from "@/lib/format";
import { hasCase, toCase, type TextCase } from "@/lib/text-case";

export const TEXT_CASES: { style: TextCase; sign: string; label: string }[] = [
  { style: "upper", sign: "AA", label: msg("UPPERCASE") },
  { style: "lower", sign: "aa", label: msg("lowercase") },
  { style: "capitalize", sign: "Aa", label: msg("Capitalize Each Word") },
];

/**
 * The "Aa" menu of one text box: rewrites that text only, in that language only. While the text
 * stays as the menu left it, the menu can also bring back how it was written before.
 */
export function TextCaseMenu({ value, lang, onChange, label, className }: { value: string; lang: string; onChange: (v: string) => void; label: string; className?: string }) {
  const t = useT();
  const [last, setLast] = useState<{ before: string; after: string } | null>(null);
  const before = last?.after === value && last.before !== value ? last.before : null;
  const usable = hasCase(value);

  return (
    <span className={cx("relative grid w-10 shrink-0 place-items-center text-[0.8rem] font-medium text-ink-soft focus-within:bg-paper-2 hover:bg-paper-2", !usable && "invisible", className)}>
      <span aria-hidden>Aa</span>
      <select
        aria-label={t("Text style: {label}", { label })}
        title={t("Text style")}
        disabled={!usable}
        value=""
        onChange={(e) => {
          const from = before ?? value;
          const after = e.target.value === "before" ? from : toCase(from, e.target.value as TextCase, lang);
          setLast({ before: from, after });
          onChange(after);
        }}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
      >
        <option value="" disabled>
          {t("Text style")}
        </option>
        {TEXT_CASES.map((c) => (
          <option key={c.style} value={c.style}>
            {t(c.label)}
          </option>
        ))}
        {before !== null && <option value="before">{t("As it was before")}</option>}
      </select>
    </span>
  );
}

/** The three styles as toolbar buttons; clicking keeps the caret and selection in the text. */
export function TextCaseButtons({ onPick }: { onPick: (style: TextCase) => void }) {
  const t = useT();
  return TEXT_CASES.map((c) => (
    <button
      key={c.style}
      type="button"
      title={t(c.label)}
      aria-label={t(c.label)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(c.style)}
      className="grid size-8 place-items-center text-[0.82rem] font-medium text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
    >
      {c.sign}
    </button>
  ));
}
