"use client";

import { useId, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { ALIGN_OPTIONS, Choice, ColorField } from "@/components/admin/StyleControls";
import type { Section } from "@/components/admin/PageSections";
import { Button } from "@/components/ui/Button";
import { Field, Select, Toggle } from "@/components/ui/Field";
import { msg, type Translate } from "@/i18n/admin";
import { sectionElements, toKeyPath, type SectionElement } from "@/lib/section-elements";
import { TEXT_SIZE, type ElementStyle, type ElementStylePatch, type ElementStyles } from "@/lib/style";

/** One text or container to style: where it is, and what the admin knows it by. */
type StyledPart = { path: string; kind: SectionElement["kind"]; name: string };

const short = (text: string) => (text.length > 48 ? `${text.slice(0, 47)}…` : text);

/** A section's texts and containers, named by their words or their number. */
export const sectionParts = (section: Section, t: Translate): StyledPart[] =>
  sectionElements(section).map(({ path, kind, excerpt, box }) => ({
    path: toKeyPath(section, path) ?? path,
    kind,
    name: box ? (box.n ? t("{name} {number}", { name: t(box.label), number: box.n }) : t(box.label)) : `“${short(excerpt)}”`,
  }));

/** The texts of a page's opening. */
export const pageParts = (t: Translate): StyledPart[] => [
  { path: "eyebrow", kind: "text", name: t("Small line above the heading") },
  { path: "headline", kind: "text", name: t("Page heading") },
  { path: "intro", kind: "text", name: t("Page intro") },
  { path: "panel", kind: "box", name: t("Panel") },
];

const SIZES = Array.from({ length: (TEXT_SIZE.max - TEXT_SIZE.min) / TEXT_SIZE.step + 1 }, (_, i) => TEXT_SIZE.min + i * TEXT_SIZE.step);
const WEIGHTS: { value: "" | NonNullable<ElementStyle["weight"]>; label: string }[] = [
  { value: "", label: msg("As designed") },
  { value: "normal", label: msg("Normal") },
  { value: "semibold", label: msg("Semi-bold") },
  { value: "bold", label: msg("Bold") },
];

/**
 * The color and style of one text, or one card's background: the same choices as the bar on the page
 * itself ("Edit page"), for the admin panel's form.
 */
export function ElementStylesPanel({ parts, value, onChange }: { parts: StyledPart[]; value: ElementStyles | undefined; onChange: (path: string, patch: ElementStylePatch) => void }) {
  const t = useT();
  const id = useId();
  const [chosen, setChosen] = useState("");
  const styled = parts.filter((p) => value?.[p.path]).length;
  const part = parts.find((p) => p.path === chosen);
  const look = part && value?.[part.path];
  const set = (patch: ElementStylePatch) => part && onChange(part.path, patch);
  if (!parts.length) return null;

  return (
    <details className="group border border-line sm:col-span-2">
      <summary className="cursor-pointer list-none px-3 py-2 text-[0.82rem] font-medium text-ink-soft select-none hover:text-ink">
        <span aria-hidden className="mr-1.5 inline-block transition-transform group-open:rotate-90">▸</span>
        {t("Single texts and cards")}
        {styled ? t(" · {count} customised", { count: styled }) : ""}
      </summary>
      <div className="grid gap-4 border-t border-line p-3">
        <Field label={t("Text or card to style")}>
          {(a) => (
            <Select {...a} id={a.id ?? id} value={part ? chosen : ""} onChange={(e) => setChosen(e.target.value)}>
              <option value="">{t("Choose…")}</option>
              {parts.map((p) => (
                <option key={p.path} value={p.path}>
                  {value?.[p.path] ? `${p.name} ●` : p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {part?.kind === "box" && <ColorField label={t("Background")} value={look?.background ?? null} onChange={(background) => set({ background })} />}
        {part && part.kind !== "box" && (
          <>
            <ColorField label={t("Text color")} value={look?.color ?? null} onChange={(color) => set({ color })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Text size")}>
                {(a) => (
                  <Select {...a} value={look?.size ?? 100} onChange={(e) => set({ size: Number(e.target.value) })}>
                    {[...new Set([...SIZES, look?.size ?? 100])].sort((x, y) => x - y).map((size) => (
                      <option key={size} value={size}>
                        {size}%
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t("Boldness")}>
                {(a) => (
                  <Select {...a} value={look?.weight ?? ""} onChange={(e) => set({ weight: (e.target.value || null) as ElementStyle["weight"] | null })}>
                    {WEIGHTS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {t(w.label)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Toggle label={t("Italic")} checked={!!look?.italic} onChange={(on) => set({ italic: on || null })} />
              <Toggle label={t("Underline")} checked={!!look?.underline} onChange={(on) => set({ underline: on || null })} />
            </div>
            <Choice label={t("Alignment")} value={look?.align ?? null} options={ALIGN_OPTIONS} onChange={(align) => set({ align: look?.align === align ? null : align })} />
          </>
        )}
        {part && look && (
          <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => set({ color: null, background: null, size: null, weight: null, italic: null, underline: null, align: null })}>
            <RotateCcw aria-hidden className="size-4" /> {t("Back to the design's own look")}
          </Button>
        )}
      </div>
    </details>
  );
}
