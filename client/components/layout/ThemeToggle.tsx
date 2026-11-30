"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useThemePref } from "@/hooks/useThemePref";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";

// Whether the page is currently drawn dark, read from <html data-theme> (set before first paint by
// the head script and kept in sync by ThemeSync). This also covers a stored "system" preference.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const isDarkNow = () => document.documentElement.getAttribute("data-theme") === "dark";

/**
 * Light / dark switch for visitors. The choice is kept in this browser only (localStorage, the same
 * key the admin's theme menu uses); the site opens light until a visitor picks dark.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation("common");
  const [, setTheme] = useThemePref();
  const dark = useSyncExternalStore(subscribe, isDarkNow, () => false);
  const label = dark ? t("a11y.themeLight") : t("a11y.themeDark");
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cx("grid size-11 place-items-center text-ink transition-colors duration-300 hover:bg-paper-2 sm:size-9", className)}
    >
      {dark ? <Sun aria-hidden strokeWidth={1.75} className="size-4.5" /> : <Moon aria-hidden strokeWidth={1.75} className="size-4.5" />}
    </button>
  );
}
