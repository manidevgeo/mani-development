"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { DISPLAY_ORDER, LOCALE_LABELS } from "@/i18n/config";
import { cx } from "@/lib/format";
import { CHROME_STYLE } from "@/lib/style";
import type { EditorLanguage } from "@/lib/translation-drafts";

/** The editing bar at the bottom of a page: the language, the page's own tools (`children`), and saving. */
export function EditorBar({
  languages,
  shownLang,
  onLanguage,
  dirty,
  saving,
  problems = 0,
  adminHref,
  onSave,
  onClose,
  children,
}: {
  languages: EditorLanguage[];
  shownLang: string;
  onLanguage: (code: string) => void;
  dirty: boolean;
  saving: boolean;
  problems?: number;
  /** Left out for people who work only on the website. */
  adminHref?: string;
  onSave: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  // Room for the bar below the page, so the footer can be reached and edited too.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const make = () => {
      document.body.style.paddingBottom = `${el.offsetHeight}px`;
      document.documentElement.style.scrollPaddingBottom = `${el.offsetHeight}px`;
    };
    const watch = new ResizeObserver(make);
    watch.observe(el);
    return () => {
      watch.disconnect();
      document.body.style.paddingBottom = "";
      document.documentElement.style.scrollPaddingBottom = "";
    };
  }, []);
  return (
    <div ref={bar} style={CHROME_STYLE} role="toolbar" aria-label={t("Page editing")} data-ed-chrome="" data-ed-toolbar="" className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-[88rem] flex-wrap items-center gap-2 px-4 py-2.5">
        <p className="mr-1 text-[0.85rem] font-semibold">{t("Editing page")}</p>
        <div role="group" aria-label={t("Language being edited")} className="inline-flex rounded-full bg-paper-2 p-1">
          {[...DISPLAY_ORDER.map((l) => ({ code: l as string, name: LOCALE_LABELS[l].native })), ...languages.map((l) => ({ code: l.code, name: l.nativeName }))].map((l) => (
            <button
              key={l.code}
              type="button"
              lang={l.code}
              aria-pressed={shownLang === l.code}
              onClick={() => onLanguage(l.code)}
              className={cx("h-8 rounded-full px-3 text-[0.8rem]", shownLang === l.code ? "bg-ink text-paper" : "text-muted hover:text-ink")}
            >
              {l.name}
            </button>
          ))}
        </div>
        {children}
        <span className="flex-1" />
        {dirty ? (
          <span className="inline-flex items-center gap-1.5 text-[0.8rem] text-warn" role="status">
            <span aria-hidden className="size-2 rounded-full bg-warn" />{" "}{t("Unsaved changes")}</span>
        ) : (
          <span className="text-[0.8rem] text-muted" role="status">{t("No changes")}</span>
        )}
        {problems > 0 && (
          <span className="text-[0.8rem] text-danger" role="alert">
            {t(problems === 1 ? "{count} problem" : "{count} problems", { count: problems })}
          </span>
        )}
        {adminHref && <a href={adminHref} title={t("Add or delete sections, cards and other items there")} className="inline-flex h-9 items-center gap-1.5 px-3 text-[0.82rem] text-muted hover:bg-paper-2 hover:text-ink">
          <ExternalLink aria-hidden className="size-4" />{" "}{t("Open in admin editor")}</a>}
        <button type="button" onClick={onClose} className="h-9 border border-line-strong px-4 text-[0.85rem] hover:border-ink">
          {dirty ? t("Cancel") : t("Close editor")}
        </button>
        <button type="button" onClick={onSave} disabled={saving || !dirty} className="h-9 bg-ink px-5 text-[0.85rem] font-medium text-paper hover:bg-accent disabled:opacity-50">
          {saving ? t("Saving…") : t("Save")}
        </button>
      </div>
    </div>
  );
}

/** A tool of the page in the bar, e.g. "Page colors". */
export function BarButton({ onClick, icon: Icon, pressed, disabled, title, children }: { onClick: () => void; icon: typeof ExternalLink; pressed?: boolean; disabled?: boolean; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      disabled={disabled}
      title={title}
      className={cx("inline-flex h-9 items-center gap-1.5 px-3 text-[0.82rem] disabled:opacity-40", pressed ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2")}
    >
      <Icon aria-hidden className="size-4" /> {children}
    </button>
  );
}
