"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, MessageSquareQuote, Pencil, Plus, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { LoadError, ServerErrors, without } from "@/components/admin/parts";
import { EmptyState, FilterTabs, IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Select, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, fieldErrorsFrom, orNull, type AdminProject, type AdminTestimonial, type TestimonialInput, type TestimonialList } from "@/lib/api";
import { cx } from "@/lib/format";
import { Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";

type Draft = { quoteKa: string; quoteEn: string; quoteRu: string; authorKa: string; authorEn: string; authorRu: string; roleKa: string; roleEn: string; roleRu: string; projectId: string; published: boolean };

const blank = (): Draft => ({ quoteKa: "", quoteEn: "", quoteRu: "", authorKa: "", authorEn: "", authorRu: "", roleKa: "", roleEn: "", roleRu: "", projectId: "", published: false });
const toDraft = (testimonial: AdminTestimonial): Draft => ({
  quoteKa: testimonial.quoteKa,
  quoteEn: testimonial.quoteEn ?? "",
  quoteRu: testimonial.quoteRu ?? "",
  authorKa: testimonial.authorKa,
  authorEn: testimonial.authorEn ?? "",
  authorRu: testimonial.authorRu ?? "",
  roleKa: testimonial.roleKa,
  roleEn: testimonial.roleEn ?? "",
  roleRu: testimonial.roleRu ?? "",
  projectId: testimonial.projectId ?? "",
  published: testimonial.published,
});
const toInput = (d: Draft): TestimonialInput => ({
  quoteKa: d.quoteKa.trim(),
  quoteEn: orNull(d.quoteEn),
  quoteRu: orNull(d.quoteRu),
  authorKa: d.authorKa.trim(),
  authorEn: orNull(d.authorEn),
  authorRu: orNull(d.authorRu),
  roleKa: d.roleKa.trim(),
  roleEn: orNull(d.roleEn),
  roleRu: orNull(d.roleRu),
  projectId: d.projectId || null,
  published: d.published,
});

function validate(d: Draft, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  const len = (v: string) => v.trim().length;
  if (len(d.quoteKa) < 20) e.quoteKa = t("The quote should be at least 20 characters.");
  else if (len(d.quoteKa) > 400) e.quoteKa = t("At most 400 characters.");
  if (len(d.quoteEn) > 400) e.quoteEn = t("At most 400 characters.");
  if (len(d.quoteRu) > 400) e.quoteRu = t("At most 400 characters.");
  if (!len(d.authorKa)) e.authorKa = t("Author is required.");
  else if (len(d.authorKa) > 100) e.authorKa = t("At most 100 characters.");
  if (len(d.authorEn) > 100) e.authorEn = t("At most 100 characters.");
  if (len(d.authorRu) > 100) e.authorRu = t("At most 100 characters.");
  if (!len(d.roleKa)) e.roleKa = t("Role or company is required.");
  else if (len(d.roleKa) > 100) e.roleKa = t("At most 100 characters.");
  if (len(d.roleEn) > 100) e.roleEn = t("At most 100 characters.");
  if (len(d.roleRu) > 100) e.roleRu = t("At most 100 characters.");
  return e;
}

const KNOWN = new Set(["quoteKa", "quoteEn", "quoteRu", "authorKa", "authorEn", "authorRu", "roleKa", "roleEn", "roleRu", "projectId", "published"]);

export function TestimonialsAdmin() {
  const t = useT();
  const { data, error, reload, update } = useApiData<TestimonialList>("/api/admin/testimonials");
  const items = useMemo(() => data?.items ?? [], [data]);
  const toast = useToast();
  const [filter, setFilter] = useState<"all" | "published" | "draft">("all");
  const [editing, setEditing] = useState<{ item: AdminTestimonial | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<AdminTestimonial | null>(null);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(() => items.filter((item) => filter === "all" || (filter === "published" ? item.published : !item.published)), [items, filter]);
  const published = items.filter((item) => item.published).length;

  const store = (next: AdminTestimonial[]) =>
    update(() => {
      const pub = next.filter((testimonial) => testimonial.published).length;
      return { items: next, counts: { all: next.length, published: pub, draft: next.length - pub } };
    });

  async function togglePublished(testimonial: AdminTestimonial) {
    try {
      const saved = await api<AdminTestimonial>(`/api/admin/testimonials/${testimonial.id}`, { method: "PATCH", body: { published: !testimonial.published } });
      store(items.map((x) => (x.id === saved.id ? saved : x)));
      toast({ tone: "info", title: testimonial.published ? t("Unpublished") : t("Published"), body: t("Quote by {authorKa}", { authorKa: testimonial.authorKa }) });
    } catch (err) {
      toast({ tone: "error", title: t("Could not change"), body: errorMessage(err) });
    }
  }

  async function remove(testimonial: AdminTestimonial) {
    setDeleting(true);
    try {
      await api(`/api/admin/testimonials/${testimonial.id}`, { method: "DELETE" });
      store(items.filter((x) => x.id !== testimonial.id));
      toast({ tone: "success", title: t("Testimonial deleted") });
      setToDelete(null);
    } catch (err) {
      toast({ tone: "error", title: t("Could not delete"), body: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t("Testimonials")}
        description={t("Published quotes rotate, one every 7 seconds, in the reviews card of the home page's contacts row, and in any Testimonials section.")}
        actions={
          <Button size="sm" onClick={() => setEditing({ item: null, key: Date.now() })}>
            <Plus aria-hidden className="size-4" />{" "}{t("New testimonial")}</Button>
        }
      />
      <Panel>
        <div className="border-b border-line p-3">
          <FilterTabs
            label={t("Filter testimonials")}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: t("All"), count: data ? items.length : undefined },
              { value: "published", label: t("Published"), count: data ? published : undefined },
              { value: "draft", label: t("Drafts"), count: data ? items.length - published : undefined },
            ]}
          />
        </div>
        {error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !data ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : rows.length === 0 ? (
          <EmptyState icon={MessageSquareQuote} title={t("Nothing here")} body={items.length ? t("No testimonials in this view.") : t("Add a client quote to show in the home page's reviews card.")} />
        ) : (
          <ul className="grid gap-px bg-line md:grid-cols-2">
            {rows.map((testimonial) => (
              <li key={testimonial.id} className="flex flex-col bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap gap-1.5">
                    <span className={cx("rounded-full px-2.5 py-0.5 text-[0.72rem] font-medium", testimonial.published ? "bg-ok-soft text-ok" : "bg-paper-2 text-muted")}>{testimonial.published ? t("Published") : t("Draft")}</span>
                    {!testimonial.quoteEn && <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[0.72rem] text-warn">{t("No English")}</span>}
                    {!testimonial.quoteRu && <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[0.72rem] text-warn">{t("No Russian")}</span>}
                  </span>
                  <div className="-mt-1 -mr-2 flex">
                    <IconButton label={testimonial.published ? t("Unpublish quote by {authorKa}", { authorKa: testimonial.authorKa }) : t("Publish quote by {authorKa}", { authorKa: testimonial.authorKa })} icon={testimonial.published ? EyeOff : Eye} onClick={() => void togglePublished(testimonial)} />
                    <IconButton viewSafe label={t("Edit quote by {authorKa}", { authorKa: testimonial.authorKa })} icon={Pencil} onClick={() => setEditing({ item: testimonial, key: Date.now() })} />
                    <IconButton label={t("Delete quote by {authorKa}", { authorKa: testimonial.authorKa })} icon={Trash2} tone="danger" onClick={() => setToDelete(testimonial)} />
                  </div>
                </div>
                <blockquote className="mt-3 flex-1 font-display text-[1.1rem] leading-snug">&ldquo;{testimonial.quoteKa}&rdquo;</blockquote>
                <p className="mt-4 text-[0.85rem]">
                  <span className="font-medium">{testimonial.authorKa}</span> <span className="text-muted">· {testimonial.roleKa}</span>
                </p>
                {testimonial.project && <p className="t-meta mt-1 text-muted">{testimonial.project.title}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {editing && (
        <TestimonialEditor
          key={editing.key}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            store(isNew ? [saved, ...items] : items.map((x) => (x.id === saved.id ? saved : x)));
            toast({ tone: "success", title: isNew ? t("Testimonial added") : t("Testimonial saved"), body: saved.authorKa });
            // Stay in the editor: it now edits the saved item, so the next save updates it.
            setEditing((e) => (e ? { ...e, item: saved } : e));
          }}
        />
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete this testimonial?")}
        description={t("The quote by {value} will be permanently removed.", { value: toDelete?.authorKa ?? "" })}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={() => toDelete && void remove(toDelete)}
      />
    </>
  );
}

function TestimonialEditor({ item, onClose, onSaved }: { item: AdminTestimonial | null; onClose: () => void; onSaved: (t: AdminTestimonial, isNew: boolean) => void }) {
  const t = useT();
  const drafts = useTranslationDrafts();
  const projects = useApiData<{ items: AdminProject[] }>("/api/admin/projects");
  const [d, setD] = useState<Draft>(() => (item ? toDraft(item) : blank()));
  const [show, setShow] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const local = validate(d, t);
  const err = (k: string) => (show ? local[k] : undefined) ?? server[k];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setServer((s) => without(s, k));
  };

  async function save() {
    setShow(true);
    if (Object.keys(local).length) return;
    setSaving(true);
    setGeneral(null);
    try {
      const body = toInput(d);
      await drafts.save(body);
      const saved = item
        ? await api<AdminTestimonial>(`/api/admin/testimonials/${item.id}`, { method: "PUT", body })
        : await api<AdminTestimonial>("/api/admin/testimonials", { method: "POST", body });
      onSaved(saved, !item);
      setSaving(false);
    } catch (e) {
      setServer(fieldErrorsFrom(e));
      setGeneral(errorMessage(e));
      setSaving(false);
    }
  }

  const options = [...(projects.data?.items ?? [])].sort((a, b) => a.titleKa.localeCompare(b.titleKa));
  // Keep the current link selectable even before the project list arrives.
  const current = item?.project && !options.some((p) => p.id === item.project?.id) ? item.project : null;

  return (
    <Translations drafts={drafts}>
    <Dialog
      open
      onClose={onClose}
      title={item ? t("Edit testimonial") : t("New testimonial")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {item ? t("Close") : t("Cancel")}
          </Button>
          <Button size="sm" loading={saving} onClick={() => void save()}>{t("Save")}</Button>
        </>
      }
    >
      <div className="grid gap-4">
        {general && <ServerErrors message={general} fields={server} known={KNOWN} />}
        <BiField label={t("Quote")} required multiline rows={4} maxLength={400} hint={t("The home page's reviews card is small: two or three sentences read best.")} ka={d.quoteKa} en={d.quoteEn} ru={d.quoteRu} onKa={(v) => set("quoteKa", v)} onEn={(v) => set("quoteEn", v)} onRu={(v) => set("quoteRu", v)} errorKa={err("quoteKa")} errorEn={err("quoteEn")} errorRu={err("quoteRu")} />
        <BiField label={t("Author")} required maxLength={100} ka={d.authorKa} en={d.authorEn} ru={d.authorRu} onKa={(v) => set("authorKa", v)} onEn={(v) => set("authorEn", v)} onRu={(v) => set("authorRu", v)} errorKa={err("authorKa")} errorEn={err("authorEn")} errorRu={err("authorRu")} />
        <BiField label={t("Role / company")} required maxLength={100} ka={d.roleKa} en={d.roleEn} ru={d.roleRu} onKa={(v) => set("roleKa", v)} onEn={(v) => set("roleEn", v)} onRu={(v) => set("roleRu", v)} errorKa={err("roleKa")} errorEn={err("roleEn")} errorRu={err("roleRu")} />
        <Field
          label={t("Related project")}
          error={err("projectId")}
          hint={projects.error ? t("Projects could not be loaded: {message}", { message: projects.error.message }) : t("Shown under the quote in Testimonials sections while the project is published (not in the home page's reviews card).")}
        >
          {(a) => (
            <Select {...a} value={d.projectId} onChange={(ev) => set("projectId", ev.target.value)}>
              <option value="">{t("None")}</option>
              {current && <option value={current.id}>{current.title}</option>}
              {options.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titleKa}
                  {p.isPublished ? "" : t(" (draft)")}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Toggle checked={d.published} onChange={(v) => set("published", v)} label={t("Published")} description={t("Show in the home page's reviews card and in Testimonials sections.")} />
      </div>
    </Dialog>
    </Translations>
  );
}
