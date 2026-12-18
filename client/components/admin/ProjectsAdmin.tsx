"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Building2, Eye, EyeOff, ExternalLink, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { EmptyState, FilterTabs, IconButton, PageHeader, Panel, SortHeader, rowClass, tableClass, theadClass, type SortDir } from "@/components/admin/ui";
import { ButtonLink, Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Img } from "@/components/ui/Img";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, type AdminProject, type ProjectCategory, type ProjectPatch, type ProjectStatus } from "@/lib/api";
import { CATEGORY_LABEL, STATUS_LABEL, cx, formatDate } from "@/lib/format";
import { useT } from "@/components/admin/i18n";

type SortKey = "position" | "title" | "status" | "progress" | "updatedAt";
const STATUSES = Object.keys(STATUS_LABEL) as ProjectStatus[];

export function ProjectsAdmin() {
  const t = useT();
  const { data, error: loadError, reload, update } = useApiData<{ items: AdminProject[] }>("/api/admin/projects");
  const projects = data?.items ?? null;
  const setProjects = (fn: (items: AdminProject[]) => AdminProject[]) => update((d) => ({ items: fn(d.items) }));
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const statusParam = params.get("status") as ProjectStatus | null;
  const status: ProjectStatus | "all" = statusParam && STATUSES.includes(statusParam) ? statusParam : "all";
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<ProjectCategory | "all">("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "position", dir: "asc" });
  const [toDelete, setToDelete] = useState<AdminProject | null>(null);

  const setStatus = (s: ProjectStatus | "all") => router.replace(s === "all" ? "/admin/projects" : `/admin/projects?status=${s}`, { scroll: false });

  const list = useMemo(() => projects ?? [], [projects]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = list.filter(
      (p) =>
        (status === "all" || p.status === status) &&
        (category === "all" || p.category === category) &&
        (!s || `${p.titleKa} ${p.titleEn ?? ""} ${p.titleRu ?? ""} ${p.locationKa} ${p.locationEn ?? ""} ${p.locationRu ?? ""} ${p.slug}`.toLowerCase().includes(s)),
    );
    const order = { planning: 0, "in-progress": 1, "on-hold": 2, completed: 3 };
    const cmp = (a: AdminProject, b: AdminProject) => {
      switch (sort.key) {
        case "position":
          return a.position - b.position;
        case "title":
          return a.titleKa.localeCompare(b.titleKa);
        case "status":
          return order[a.status] - order[b.status];
        case "progress":
          return a.progress - b.progress;
        case "updatedAt":
          return a.updatedAt.localeCompare(b.updatedAt);
      }
    };
    return [...filtered].sort((a, b) => (sort.dir === "asc" ? cmp(a, b) : -cmp(a, b)));
  }, [list, q, status, category, sort]);

  const toggleSort = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }));
  // Place numbers only make sense on the whole list in website order.
  const orderMode = status === "all" && category === "all" && !q.trim() && sort.key === "position" && sort.dir === "asc";
  const showOrder = () => {
    setQ("");
    setCategory("all");
    setStatus("all");
    setSort({ key: "position", dir: "asc" });
  };

  /** Moves a project to a 0-based place and saves the whole order. */
  async function move(p: AdminProject, to: number) {
    const ids = [...list].sort((a, b) => a.position - b.position).map((x) => x.id).filter((id) => id !== p.id);
    ids.splice(to, 0, p.id);
    const place = new Map(ids.map((id, i) => [id, i]));
    setProjects((items) => items.map((x) => ({ ...x, position: place.get(x.id) ?? x.position })));
    try {
      const res = await api<{ items: AdminProject[] }>("/api/admin/projects/order", { method: "PUT", body: { ids } });
      setProjects(() => res.items);
      toast({ tone: "success", title: t("Moved to place {value}", { value: to + 1 }), body: p.titleKa });
    } catch (error) {
      toast({ tone: "error", title: t("Could not save the order"), body: errorMessage(error, p.titleKa) });
      reload();
    }
  }

  async function save(p: AdminProject, patch: ProjectPatch, success: string) {
    try {
      const updated = await api<AdminProject>(`/api/admin/projects/${p.id}`, { method: "PATCH", body: patch });
      setProjects((items) => items.map((x) => (x.id === p.id ? updated : x)));
      toast({ tone: "success", title: success, body: p.titleKa });
    } catch (error) {
      toast({ tone: "error", title: t("Could not save"), body: errorMessage(error, p.titleKa) });
    }
  }

  // Marking a project completed sets it to 100% and, if missing, today's completion date (server side).
  const changeStatus = (p: AdminProject, next: ProjectStatus) => void save(p, { status: next }, t("Status: {status}", { status: t(STATUS_LABEL[next]) }));

  const toggleFeatured = (p: AdminProject) => void save(p, { featured: !p.featured }, p.featured ? t("No longer featured") : t("Featured"));
  const togglePublished = (p: AdminProject) => void save(p, { isPublished: !p.isPublished }, p.isPublished ? t("Unpublished") : t("Published"));

  async function remove(p: AdminProject) {
    try {
      await api(`/api/admin/projects/${p.id}`, { method: "DELETE" });
      setProjects((items) => items.filter((x) => x.id !== p.id));
      toast({ tone: "success", title: t("Project deleted"), body: p.titleKa });
    } catch (error) {
      toast({ tone: "error", title: t("Could not delete"), body: error instanceof Error ? error.message : p.titleKa });
    }
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: list.length };
    for (const p of list) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [list]);

  return (
    <>
      <PageHeader
        title={t("Projects")}
        description={t("Published projects appear on the Projects page. Featured ones also show in Featured projects sections.")}
        actions={
          <ButtonLink href="/admin/projects/new" size="sm">
            <Plus aria-hidden className="size-4" />{" "}{t("New project")}</ButtonLink>
        }
      />

      <Panel>
        <div className="flex flex-col gap-3 border-b border-line p-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterTabs
            label={t("Filter by status")}
            value={status}
            onChange={setStatus}
            options={[{ value: "all", label: t("All"), count: counts.all }, ...STATUSES.map((s) => ({ value: s, label: t(STATUS_LABEL[s]), count: counts[s] ?? 0 }))]}
          />
          <div className="flex gap-2">
            <label className="relative flex-1 lg:w-60">
              <span className="sr-only">{t("Search projects")}</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("Search title, place, slug")}
                className="h-9 w-full border border-line-strong bg-card pr-3 pl-9 text-[0.85rem] focus:border-ink focus:outline-none"
              />
            </label>
            <label className="sr-only" htmlFor="cat">{t("Category")}</label>
            <select
              id="cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProjectCategory | "all")}
              className="h-9 border border-line-strong bg-card px-3 text-[0.85rem] focus:border-ink focus:outline-none"
            >
              <option value="all">{t("All categories")}</option>
              {(Object.keys(CATEGORY_LABEL) as ProjectCategory[]).map((c) => (
                <option key={c} value={c}>
                  {t(CATEGORY_LABEL[c])}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadError ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[0.9rem] text-danger">{loadError.message}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={reload}>{t("Try again")}</Button>
          </div>
        ) : projects === null ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={list.length ? t("No projects match") : t("No projects yet")}
            body={list.length ? t("Try another status, category or search term.") : t("Create your first project, then publish it to show it on the website.")}
            action={
              list.length ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQ("");
                    setCategory("all");
                    setStatus("all");
                  }}
                >{t("Clear filters")}</Button>
              ) : (
                <ButtonLink href="/admin/projects/new" size="sm">{t("New project")}</ButtonLink>
              )
            }
          />
        ) : (
          <>
            {!orderMode && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-4 py-2.5 text-[0.82rem] text-muted">{t("The website shows projects in the order of the # column. To change it, clear the filters and sort by #.")}<button type="button" onClick={showOrder} className="font-medium text-ink underline underline-offset-2 hover:text-accent-fg">{t("Show order")}</button>
              </p>
            )}
            <div className="relative hidden overflow-x-auto xl:block">
              <table className={tableClass}>
                <caption className="sr-only">{t("Projects, sortable by column")}</caption>
                <thead className={theadClass}>
                  <tr>
                    <SortHeader label="#" active={sort.key === "position"} dir={sort.dir} onClick={() => toggleSort("position")} className="w-20" />
                    <SortHeader label={t("Project")} active={sort.key === "title"} dir={sort.dir} onClick={() => toggleSort("title")} />
                    <th scope="col" className="px-4 py-3 text-left font-medium max-[1799px]:hidden">{t("Category")}</th>
                    <SortHeader label={t("Status")} active={sort.key === "status"} dir={sort.dir} onClick={() => toggleSort("status")} />
                    <SortHeader label={t("Progress")} active={sort.key === "progress"} dir={sort.dir} onClick={() => toggleSort("progress")} />
                    <SortHeader label={t("Updated")} active={sort.key === "updatedAt"} dir={sort.dir} onClick={() => toggleSort("updatedAt")} className="max-2xl:hidden" />
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">{t("Actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className={rowClass}>
                      <td className="px-4 py-3">
                        <PlaceCell project={p} total={list.length} editable={orderMode} onMove={move} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative size-11 shrink-0 overflow-hidden">
                            <Img src={p.cover.src} alt="" sizes="44px" />
                          </div>
                          {/* A cap, so long titles are cut short instead of widening the table past the panel. */}
                          <div className="min-w-0 max-w-[12rem] 2xl:max-w-[16rem]">
                            <Link href={`/admin/projects/${p.id}/edit`} className="block truncate font-medium hover:text-accent-fg" title={p.titleKa}>
                              {p.titleKa}
                            </Link>
                            <span className="block truncate text-[0.8rem] text-muted">
                              {p.isPublished ? t("Published") : t("Draft")} · {p.locationKa}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-soft max-[1799px]:hidden">{t(CATEGORY_LABEL[p.category])}</td>
                      <td className="px-4 py-3">
                        <StatusSelect project={p} onChange={changeStatus} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="h-1 w-16 overflow-hidden rounded-full bg-line">
                            <span className="block h-full rounded-full bg-ink" style={{ width: `${p.progress}%` }} />
                          </span>
                          <span className="tabular-nums text-muted">{p.progress}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted max-2xl:hidden">{formatDate(p.updatedAt, t)}</td>
                      <td className="px-4 py-3">
                        <RowActions project={p} onFeature={toggleFeatured} onPublish={togglePublished} onDelete={setToDelete} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* The cards up to laptop width: the table needs more room than a tablet gives (long Georgian labels). */}
            <ul className="divide-y divide-line xl:hidden">
              {rows.map((p) => (
                <li key={p.id} className="p-4">
                  <div className="flex gap-3">
                    <div className="pt-1">
                      <PlaceCell project={p} total={list.length} editable={orderMode} onMove={move} />
                    </div>
                    <div className="relative size-16 shrink-0 overflow-hidden">
                      <Img src={p.cover.src} alt="" sizes="64px" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/projects/${p.id}/edit`} className="block truncate font-medium">
                        {p.titleKa}
                      </Link>
                      <p className="truncate text-[0.8rem] text-muted">
                        {p.isPublished ? t("Published") : t("Draft")} · {t(CATEGORY_LABEL[p.category])}
                      </p>
                      <div className="mt-2">
                        <StatusSelect project={p} onChange={changeStatus} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="t-meta text-muted">
                      {p.progress}% · {formatDate(p.updatedAt, t)}
                    </span>
                    <RowActions project={p} onFeature={toggleFeatured} onPublish={togglePublished} onDelete={setToDelete} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete \"{titleKa}\"?", { titleKa: toDelete?.titleKa })}
        description={t("The project will be removed from the website and the admin. This cannot be undone.")}
        confirmLabel={t("Delete project")}
        onConfirm={() => {
          if (toDelete) void remove(toDelete);
          setToDelete(null);
        }}
      />
    </>
  );
}

/** The project's place (1-based). Type a number and press Enter, or leave the box, to move it there. */
function PlaceCell({ project: p, total, editable, onMove }: { project: AdminProject; total: number; editable: boolean; onMove: (p: AdminProject, to: number) => void }) {
  const t = useT();
  const place = p.position + 1;
  if (!editable) return <span className="tabular-nums text-muted">{place}</span>;
  const commit = (input: HTMLInputElement) => {
    const n = Number.parseInt(input.value, 10);
    if (!Number.isFinite(n)) {
      input.value = String(place);
      return;
    }
    const to = Math.min(Math.max(n, 1), total);
    input.value = String(to);
    if (to !== place) onMove(p, to - 1);
  };
  return (
    <input
      // A new key resets the box when the saved place changes.
      key={place}
      type="number"
      inputMode="numeric"
      min={1}
      max={total}
      defaultValue={place}
      aria-label={t("Place of {titleKa} (1 to {total})", { titleKa: p.titleKa, total })}
      title={t("Type a place and press Enter")}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => commit(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = String(place);
          e.currentTarget.blur();
        }
      }}
      className="h-8 w-14 border border-line-strong bg-card px-2 text-center text-[0.85rem] tabular-nums [appearance:textfield] focus:border-ink focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
  );
}

function StatusSelect({ project, onChange }: { project: AdminProject; onChange: (p: AdminProject, s: ProjectStatus) => void }) {
  const t = useT();
  return (
    <div className="relative inline-flex max-w-full">
      {/* Long Georgian labels wrap instead of running past a phone's edge. */}
      <StatusBadge status={project.status} label={t(STATUS_LABEL[project.status])} className="pointer-events-none max-w-full pr-6 leading-tight whitespace-normal!" />
      <label className="sr-only" htmlFor={`st-${project.id}`}>{t("Change status for {titleKa}", { titleKa: project.titleKa })}
      </label>
      <select
        id={`st-${project.id}`}
        value={project.status}
        onChange={(e) => onChange(project, e.target.value as ProjectStatus)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(STATUS_LABEL[s])}
          </option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[0.55rem] opacity-60">
        ▼
      </span>
    </div>
  );
}

function RowActions({
  project: p,
  onFeature,
  onPublish,
  onDelete,
}: {
  project: AdminProject;
  onFeature: (p: AdminProject) => void;
  onPublish: (p: AdminProject) => void;
  onDelete: (p: AdminProject) => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center justify-end gap-0.5">
      <button
        type="button"
        onClick={() => onPublish(p)}
        aria-pressed={p.isPublished}
        aria-label={p.isPublished ? t("Unpublish {titleKa}", { titleKa: p.titleKa }) : t("Publish {titleKa}", { titleKa: p.titleKa })}
        title={p.isPublished ? t("Published (click to hide)") : t("Draft (click to publish)")}
        className={cx("grid size-9 place-items-center hover:bg-paper-2", p.isPublished ? "text-ok" : "text-muted")}
      >
        {p.isPublished ? <Eye aria-hidden className="size-4" /> : <EyeOff aria-hidden className="size-4" />}
      </button>
      <button
        type="button"
        onClick={() => onFeature(p)}
        aria-pressed={p.featured}
        aria-label={p.featured ? t("Unfeature {titleKa}", { titleKa: p.titleKa }) : t("Feature {titleKa}", { titleKa: p.titleKa })}
        title={p.featured ? t("Featured") : t("Feature")}
        className={cx("grid size-9 place-items-center hover:bg-paper-2", p.featured ? "text-accent-fg" : "text-muted")}
      >
        <Star aria-hidden className={cx("size-4", p.featured && "fill-current")} />
      </button>
      {p.isPublished && (
        <Link
          href={`/projects/${p.slug}`}
          target="_blank"
          className="grid size-9 place-items-center text-muted hover:bg-paper-2 hover:text-ink"
          aria-label={t("View {titleKa} on website (new tab)", { titleKa: p.titleKa })}
          title={t("View on website")}
        >
          <ExternalLink aria-hidden className="size-4" />
        </Link>
      )}
      <Link href={`/admin/projects/${p.id}/edit`} className="grid size-9 place-items-center text-muted hover:bg-paper-2 hover:text-ink" aria-label={t("Edit {titleKa}", { titleKa: p.titleKa })} title={t("Edit")}>
        <Pencil aria-hidden className="size-4" />
      </Link>
      <IconButton label={t("Delete {titleKa}", { titleKa: p.titleKa })} icon={Trash2} tone="danger" onClick={() => onDelete(p)} />
    </div>
  );
}
