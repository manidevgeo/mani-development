"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, FileText, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyState, IconButton, PageHeader, Panel, rowClass, tableClass, theadClass } from "@/components/admin/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, type PageSummary } from "@/lib/api";
import { cx, formatDate } from "@/lib/format";
import { useT } from "@/components/admin/i18n";

/** Where a page lives on the public website. Built-in pages keep their fixed addresses. */
export function publicPathOf(page: Pick<PageSummary, "kind" | "systemKey" | "slug">): string {
  if (page.kind === "system") return page.systemKey === "home" ? "/" : `/${page.systemKey}`;
  return `/${page.slug}`;
}

export function PagesAdmin() {
  const t = useT();
  const toast = useToast();
  const { data, error, reload, update } = useApiData<{ items: PageSummary[] }>("/api/admin/pages");
  const [toDelete, setToDelete] = useState<PageSummary | null>(null);
  const pages = data?.items ?? null;

  async function remove(page: PageSummary) {
    try {
      await api(`/api/admin/pages/${page.id}`, { method: "DELETE" });
      update((d) => ({ items: d.items.filter((p) => p.id !== page.id) }));
      toast({ tone: "success", title: t("Page deleted"), body: page.titleKa });
    } catch (err) {
      toast({ tone: "error", title: t("Could not delete"), body: err instanceof Error ? err.message : page.titleKa });
    }
  }

  return (
    <>
      <PageHeader
        title={t("Pages")}
        description={t("Built-in pages (home, projects, services, about, contact) and your own pages. Published custom pages appear at their own address.")}
        actions={
          <ButtonLink href="/admin/pages/new" size="sm">
            <Plus aria-hidden className="size-4" />{" "}{t("New page")}</ButtonLink>
        }
      />
      <Panel>
        {error ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[0.9rem] text-danger">{error.message}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={reload}>{t("Try again")}</Button>
          </div>
        ) : pages === null ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : pages.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={t("No pages yet")}
            body={t("Create a page, add headings, text and images, then publish it.")}
            action={
              <ButtonLink href="/admin/pages/new" size="sm">{t("New page")}</ButtonLink>
            }
          />
        ) : (
          <div className="relative overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">{t("Pages")}</caption>
              <thead className={theadClass}>
                <tr>
                  <th scope="col" className="px-4 py-3 text-left font-medium">{t("Page")}</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium max-sm:hidden">{t("Address")}</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium max-sm:hidden">{t("Status")}</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium max-md:hidden">{t("Menu")}</th>
                  <th scope="col" className="px-4 py-3 text-left font-medium max-xl:hidden">{t("Updated")}</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">{t("Actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.id} className={rowClass}>
                    <td className="px-4 py-3 break-words max-sm:px-3">
                      <Link href={`/admin/pages/${p.id}/edit`} className="font-medium hover:text-accent-fg">
                        {p.titleKa}
                      </Link>
                      {p.titleEn && <span className="block text-[0.8rem] text-muted">{p.titleEn}</span>}
                      {p.titleRu && <span className="block text-[0.8rem] text-muted">{p.titleRu}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {/* On phones the status sits here, so the table fits the screen (long Georgian words). */}
                        <span className={cx("rounded-full px-2 py-0.5 text-[0.72rem] sm:hidden", p.isPublished ? "bg-ok-soft text-ok" : "bg-paper-2 text-muted")}>
                          {p.isPublished ? t("Published") : t("Draft")}
                        </span>
                        {p.kind === "system" && (
                          <span className="inline-flex items-center gap-1 text-[0.72rem] text-muted">
                            <Lock aria-hidden className="size-3" />{" "}{t("Built-in")}</span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[0.8rem] text-muted max-sm:hidden">{publicPathOf(p)}</td>
                    <td className="px-4 py-3 max-sm:hidden">
                      <span className={cx("rounded-full px-2.5 py-1 text-[0.75rem] whitespace-nowrap", p.isPublished ? "bg-ok-soft text-ok" : "bg-paper-2 text-muted")}>
                        {p.isPublished ? t("Published") : t("Draft")}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-md:hidden">
                      {p.inHeader || p.inFooter ? (
                        <span className="flex flex-wrap gap-1">
                          {p.inHeader && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[0.72rem] text-ink-soft">{t("Top")}</span>}
                          {p.inFooter && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[0.72rem] text-ink-soft">{t("Footer")}</span>}
                        </span>
                      ) : (
                        <span className="text-[0.8rem] text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted max-xl:hidden">{formatDate(p.updatedAt, t)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5">
                        {p.isPublished && (
                          <Link
                            href={publicPathOf(p)}
                            target="_blank"
                            className="grid size-9 place-items-center text-muted hover:bg-paper-2 hover:text-ink"
                            aria-label={t("View {titleKa} on website (new tab)", { titleKa: p.titleKa })}
                            title={t("View on website")}
                          >
                            <ExternalLink aria-hidden className="size-4" />
                          </Link>
                        )}
                        <Link
                          href={`/admin/pages/${p.id}/edit`}
                          className="grid size-9 place-items-center text-muted hover:bg-paper-2 hover:text-ink"
                          aria-label={t("Edit {titleKa}", { titleKa: p.titleKa })}
                          title={t("Edit")}
                        >
                          <Pencil aria-hidden className="size-4" />
                        </Link>
                        {p.kind === "custom" && <IconButton label={t("Delete {titleKa}", { titleKa: p.titleKa })} icon={Trash2} tone="danger" onClick={() => setToDelete(p)} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete \"{titleKa}\"?", { titleKa: toDelete?.titleKa })}
        description={t("The page and its menu links will be removed from the website. This cannot be undone.")}
        confirmLabel={t("Delete page")}
        onConfirm={() => {
          if (toDelete) void remove(toDelete);
          setToDelete(null);
        }}
      />
    </>
  );
}
