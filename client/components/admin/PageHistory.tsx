"use client";

import { useEffect, useRef, useState } from "react";
import { History } from "lucide-react";
import { sectionLabel, type SectionType } from "@/components/admin/PageSections";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, type LoadedVersion, type RestoreNotice, type VersionList } from "@/lib/api";
import {
  createLoadGate,
  discardPrompt,
  isEmptyNotice,
  loadErrorToast,
  loadPath,
  noticeLines,
  ORIGINAL_LABEL,
  versionLabel,
  versionMeta,
  type HistoryTarget,
} from "@/lib/page-history";
import { useT } from "@/components/admin/i18n";

/** One key per target, for the button that is loading. Version ids are uuids, so "original" never clashes. */
const keyOf = (target: HistoryTarget) => (target.kind === "original" ? "original" : target.id);

/**
 * The History panel of both page editors (architecture AD-7, AD-11): the page's saved versions,
 * newest first, each with a Load button, and for a built-in page its original launch version with
 * a Reset to original button (architecture AD-5). Loading only fills the editor; nothing changes
 * on the website until the admin saves. Over unsaved changes it asks first.
 */
export function PageHistory({
  pageId,
  open,
  onClose,
  dirty,
  onLoaded,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  /** The editor has unsaved changes: loading asks before replacing them. */
  dirty: boolean;
  /** Called with the newest load (a version or the original) only; the editor applies it with applyLoaded. */
  onLoaded: (loaded: LoadedVersion) => void;
}) {
  const t = useT();
  const toast = useToast();
  const list = useApiData<VersionList>(open ? `/api/admin/pages/${pageId}/versions` : null);
  const { reload } = list;
  const gate = useRef(createLoadGate());
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  // Kept after closing, so the prompt's wording doesn't change while it closes.
  const [confirm, setConfirm] = useState<{ target: HistoryTarget; open: boolean } | null>(null);
  const closeConfirm = () => setConfirm((c) => c && { ...c, open: false });

  // The list is fetched again each time the panel opens. A load still running when the panel
  // closes (or the editor does) is dropped, so it can never replace edits made afterwards.
  useEffect(() => {
    if (open) return;
    const g = gate.current;
    g.cancel();
  }, [open]);
  useEffect(() => {
    const g = gate.current;
    return () => g.cancel();
  }, []);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setLoadingKey(null);
  }

  async function load(target: HistoryTarget) {
    const { signal, isCurrent } = gate.current.begin();
    setLoadingKey(keyOf(target));
    try {
      const loaded = await api<LoadedVersion>(loadPath(pageId, target), { signal });
      if (!isCurrent()) return;
      onLoaded(loaded);
      onClose();
      toast({
        tone: "info",
        title: target.kind === "original" ? t("Original launch version loaded") : t("Version loaded"),
        body: t("Check it, then Save to publish it. Cancel leaves the website as it is."),
      });
    } catch (error) {
      if (!isCurrent()) return;
      const { title, body, reload: again } = loadErrorToast(target.kind, error, t);
      toast({ tone: "error", title, body });
      if (again) reload();
    } finally {
      if (isCurrent()) setLoadingKey(null);
    }
  }

  const choose = (target: HistoryTarget) => (dirty ? setConfirm({ target, open: true }) : void load(target));
  const items = list.data?.items ?? [];
  const hasOriginal = list.data?.hasOriginal ?? false;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={t("Page history")}
        description={
          hasOriginal
            ? t("The last 20 saved versions of this page, and how it looked at launch. Loading one puts it in the editor; the website changes only when you save.")
            : t("The last 20 saved versions of this page. Loading one puts it in the editor; the website changes only when you save.")
        }
      >
        {list.error ? (
          <p className="py-6 text-center text-[0.88rem] text-muted">
            {list.error.status === 404 ? t("History isn't available yet.") : t("Could not load the history. {message}", { message: list.error.message })}
          </p>
        ) : !list.data ? (
          <div className="h-40 animate-pulse rounded-md bg-paper-2" aria-busy="true" />
        ) : (
          <>
            {items.length === 0 ? (
              <p className="py-6 text-center text-[0.88rem] text-muted">{t("No saved versions yet. Each save adds one.")}</p>
            ) : (
              <ol className="divide-y divide-line">
                {items.map((item, i) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-[0.9rem] font-medium">
                        {versionLabel(item, t)}
                        {i === 0 && <span className="ml-2 text-[0.78rem] font-normal text-muted">{t("Latest")}</span>}
                      </p>
                      <p className="text-[0.8rem] text-muted">{versionMeta(item, t)}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => choose({ kind: "version", id: item.id })}
                      loading={loadingKey === item.id}
                      aria-label={t("Load {value}, {value2}", { value: versionLabel(item, t), value2: versionMeta(item, t) })}
                    >{t("Load")}</Button>
                  </li>
                ))}
              </ol>
            )}
            {hasOriginal && (
              <div className="flex items-center justify-between gap-3 border-t border-line py-3">
                <div className="min-w-0">
                  <p className="text-[0.9rem] font-medium">{t(ORIGINAL_LABEL)}</p>
                  <p className="text-[0.8rem] text-muted">{t("How this page looked when the website launched.")}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => choose({ kind: "original" })}
                  loading={loadingKey === "original"}
                  aria-label={t("Reset to original: {label}", { label: t(ORIGINAL_LABEL) })}
                >{t("Reset to original")}</Button>
              </div>
            )}
          </>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirm?.open ?? false}
        onClose={closeConfirm}
        title={t("Discard unsaved changes?")}
        description={discardPrompt(confirm?.target.kind ?? "version", t).description}
        confirmLabel={discardPrompt(confirm?.target.kind ?? "version", t).confirmLabel}
        onConfirm={() => {
          const target = confirm?.target;
          closeConfirm();
          if (target) void load(target);
        }}
      />
    </>
  );
}

/** The button that opens the History panel. */
export function HistoryButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const t = useT();
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} className={className}>
      <History aria-hidden className="size-4" />{" "}{t("History")}</Button>
  );
}

/** What loading a version left out or changed; shown until the admin saves or loads something else. */
export function RestoreNoticeBox({ notice, className }: { notice: RestoreNotice | null; className?: string }) {
  const t = useT();
  if (!notice || isEmptyNotice(notice)) return null;
  return (
    <div role="status" className={className ?? "mb-6 border border-warn/40 bg-card px-4 py-3 text-[0.85rem]"}>
      <p className="font-medium">{t("Some of this version couldn’t come back")}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
        {noticeLines(notice, (type) => t(sectionLabel(type as SectionType)), t).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
