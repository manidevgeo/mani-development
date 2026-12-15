"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cx } from "@/lib/format";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, localizeHref, type SiteLocale } from "./config";
import { useLanguages, useLocale, useLocalePath } from "./client";

function rememberLocale(locale: SiteLocale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

/**
 * The header's language menu: a button with the current language's short label that opens a list
 * of every language (KA, EN, RU, then any the admin added). The chosen language is white, the
 * others gold. Each entry is a real link to the same page in that language (it works without
 * JavaScript and can be opened in a new tab); a normal click switches in place with a client-side
 * navigation, keeping the query string, hash and scroll position.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t } = useTranslation("common");
  const locale = useLocale();
  const languages = useLanguages();
  const router = useRouter();
  const path = useLocalePath(usePathname());
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = languages.find((l) => l.code === locale) ?? languages[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    // Tabbing out of the menu closes it.
    const onFocus = (e: FocusEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  const onClick = (e: MouseEvent<HTMLAnchorElement>, target: SiteLocale) => {
    rememberLocale(target);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setOpen(false);
    if (target === locale) return;
    const { search, hash } = window.location;
    router.replace(`${localizeHref(path, target)}${search}${hash}`, { scroll: false });
  };

  return (
    <div ref={root} className={cx("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${t("language.label")}: ${current?.native ?? ""}`}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "inline-flex h-11 items-center gap-1 px-2 text-[0.8125rem] font-semibold tracking-[0.06em] text-white transition-colors",
          "hover:text-[var(--gold-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        )}
      >
        <span lang={current?.htmlLang}>{current?.short}</span>
        <ChevronDown aria-hidden className={cx("size-4 text-gold transition-transform duration-200", open && "rotate-180")} strokeWidth={2} />
      </button>

      <nav
        id={listId}
        aria-label={t("language.label")}
        hidden={!open}
        className="absolute top-[calc(100%+0.375rem)] end-0 z-50 min-w-[11rem] overflow-hidden rounded-[10px] border border-[rgb(181_151_91/0.4)] bg-[rgb(27_26_23/0.97)] py-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.6)] backdrop-blur-[8px]"
      >
        <ul>
          {languages.map((l) => {
            const active = l.code === locale;
            return (
              <li key={l.code}>
                <a
                  href={localizeHref(path, l.code)}
                  hrefLang={l.htmlLang}
                  lang={l.htmlLang}
                  aria-current={active ? "true" : undefined}
                  onClick={(e) => onClick(e, l.code)}
                  className={cx(
                    "flex min-h-11 items-center justify-between gap-4 px-4 text-[0.9375rem] transition-colors",
                    "focus-visible:bg-white/5 focus-visible:outline-none",
                    active ? "text-white" : "text-gold hover:bg-white/5 hover:text-white",
                  )}
                >
                  <span>{l.native}</span>
                  <span className={cx("text-[0.75rem] font-semibold tracking-[0.06em]", active ? "text-white" : "text-gold/80")}>{l.short}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
