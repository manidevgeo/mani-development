"use client";

import { useT } from "@/components/admin/i18n";
import { LibraryIcon } from "@/components/ui/LibraryIcon";
import { cx } from "@/lib/format";
import { ICONS, type IconName } from "@/lib/icons";

/** The icon library, to choose from. */
export function IconGrid({ value, onChange }: { value: string | undefined; onChange: (icon: IconName) => void }) {
  const t = useT();
  return (
    <div role="group" aria-label={t("Choose an icon")} className="grid max-h-[13.5rem] w-[min(25rem,100%)] grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1 overflow-y-auto overscroll-contain">
      {ICONS.map((icon) => {
        const name = t(icon.label);
        return (
          <button
            key={icon.name}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={value === icon.name}
            onClick={() => onChange(icon.name)}
            className={cx("grid aspect-square place-items-center rounded-sm", value === icon.name ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2 hover:text-ink")}
          >
            <LibraryIcon name={icon.name} fallback="info" className="size-6" />
          </button>
        );
      })}
    </div>
  );
}
