"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { LibraryIcon } from "@/components/ui/LibraryIcon";
import { cx } from "@/lib/format";
import { ICON_GROUPS, type IconName } from "@/lib/icons";

/** The icon library to choose from, by subject, with a search in the admin's language and in English. */
export function IconGrid({ value, onChange }: { value: string | undefined; onChange: (icon: IconName) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const groups = ICON_GROUPS.map((g) => ({
    label: t(g.label),
    icons: g.icons.map((i) => ({ name: i.name, label: t(i.label), english: i.label })),
  }))
    // A group's own name finds all of it ("transport").
    .map((g) => ({ ...g, icons: g.label.toLowerCase().includes(wanted) ? g.icons : g.icons.filter((i) => [i.label, i.english, i.name].some((s) => s.toLowerCase().includes(wanted))) }))
    .filter((g) => g.icons.length);

  return (
    <div className="w-[25rem] max-w-full">
      <label className="mb-2 flex h-9 items-center gap-2 border border-line-strong px-2.5 focus-within:border-ink">
        <Search aria-hidden className="size-4 shrink-0 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("Search icons")}
          placeholder={t("Search icons")}
          className="min-w-0 flex-1 bg-transparent text-[0.85rem] text-ink placeholder:text-muted focus:outline-none"
        />
      </label>
      <div role="group" aria-label={t("Choose an icon")} className="h-[min(17rem,45vh)] overflow-y-auto overscroll-contain">
        {groups.length === 0 && <p className="py-6 text-center text-[0.82rem] text-muted">{t("No icon has that name.")}</p>}
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label} className="mb-2">
            <h3 className="sticky top-0 z-10 bg-card py-1 text-[0.72rem] font-semibold text-muted">{g.label}</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1">
              {g.icons.map((icon) => (
                <button
                  key={icon.name}
                  type="button"
                  title={icon.label}
                  aria-label={icon.label}
                  aria-pressed={value === icon.name}
                  onClick={() => onChange(icon.name)}
                  className={cx("grid aspect-square place-items-center rounded-sm", value === icon.name ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2 hover:text-ink")}
                >
                  <LibraryIcon name={icon.name} fallback="info" className="size-6" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
