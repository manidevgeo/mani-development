"use client";

import { useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import Link from "next/link";
import { ArrowDown, ArrowUp, Briefcase, Check, ExternalLink, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { DragHandleButton, LoadError, ServerErrors, without } from "@/components/admin/parts";
import { EmptyState, IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, fieldErrorsFrom, orNull, saveOrder, type AdminService, type ServiceInput } from "@/lib/api";
import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { cx, slugify } from "@/lib/format";
import { languageName, Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";
import { baseText, type TranslationDrafts } from "@/lib/translation-drafts";

type Draft = {
  slug: string;
  titleKa: string;
  titleEn: string;
  titleRu: string;
  summaryKa: string;
  summaryEn: string;
  summaryRu: string;
  descriptionKa: string;
  descriptionEn: string;
  descriptionRu: string;
  featuresKa: string;
  featuresEn: string;
  featuresRu: string;
  /** An image chosen before images were dropped from the form; kept as is when saving. */
  imageId: string | null;
  visible: boolean;
};

const blank = (): Draft => ({
  slug: "",
  titleKa: "",
  titleEn: "",
  titleRu: "",
  summaryKa: "",
  summaryEn: "",
  summaryRu: "",
  descriptionKa: "",
  descriptionEn: "",
  descriptionRu: "",
  featuresKa: "",
  featuresEn: "",
  featuresRu: "",
  imageId: null,
  visible: true,
});

const toDraft = (s: AdminService): Draft => ({
  slug: s.slug,
  titleKa: s.titleKa,
  titleEn: s.titleEn ?? "",
  titleRu: s.titleRu ?? "",
  summaryKa: s.summaryKa,
  summaryEn: s.summaryEn ?? "",
  summaryRu: s.summaryRu ?? "",
  descriptionKa: s.descriptionKa,
  descriptionEn: s.descriptionEn ?? "",
  descriptionRu: s.descriptionRu ?? "",
  featuresKa: s.featuresKa.join("\n"),
  featuresEn: s.featuresEn.join("\n"),
  featuresRu: s.featuresRu.join("\n"),
  imageId: s.imageId ?? null,
  visible: s.visible,
});

/** One list item per non-empty line. */
export const lines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function toInput(d: Draft): ServiceInput {
  return {
    slug: orNull(d.slug),
    titleKa: d.titleKa.trim(),
    titleEn: orNull(d.titleEn),
    titleRu: orNull(d.titleRu),
    summaryKa: d.summaryKa.trim(),
    summaryEn: orNull(d.summaryEn),
    summaryRu: orNull(d.summaryRu),
    descriptionKa: d.descriptionKa.trim(),
    descriptionEn: orNull(d.descriptionEn),
    descriptionRu: orNull(d.descriptionRu),
    featuresKa: lines(d.featuresKa),
    featuresEn: lines(d.featuresEn),
    featuresRu: lines(d.featuresRu),
    imageId: d.imageId,
    visible: d.visible,
  };
}

function featureError(text: string, t: Translate) {
  const l = lines(text);
  if (l.length > 12) return t("At most 12 items.");
  if (l.some((x) => x.length > 100)) return t("Each item: at most 100 characters.");
  return undefined;
}

function validate(d: Draft, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  const len = (v: string) => v.trim().length;
  if (len(d.titleKa) < 3) e.titleKa = t("At least 3 characters.");
  else if (len(d.titleKa) > 80) e.titleKa = t("At most 80 characters.");
  if (len(d.titleEn) > 80) e.titleEn = t("At most 80 characters.");
  if (len(d.titleRu) > 80) e.titleRu = t("At most 80 characters.");
  if (len(d.summaryKa) < 10) e.summaryKa = t("Add a short summary (10+ characters).");
  else if (len(d.summaryKa) > 200) e.summaryKa = t("At most 200 characters.");
  if (len(d.summaryEn) > 200) e.summaryEn = t("At most 200 characters.");
  if (len(d.summaryRu) > 200) e.summaryRu = t("At most 200 characters.");
  if (len(d.descriptionKa) < 20) e.descriptionKa = t("Describe the service (20+ characters).");
  else if (len(d.descriptionKa) > 2000) e.descriptionKa = t("At most 2000 characters.");
  if (len(d.descriptionEn) > 2000) e.descriptionEn = t("At most 2000 characters.");
  if (len(d.descriptionRu) > 2000) e.descriptionRu = t("At most 2000 characters.");
  const fk = featureError(d.featuresKa, t);
  const fe = featureError(d.featuresEn, t);
  const fr = featureError(d.featuresRu, t);
  if (fk) e.featuresKa = fk;
  if (fe) e.featuresEn = fe;
  if (fr) e.featuresRu = fr;
  if (d.slug.trim() && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug.trim())) e.slug = t("Lowercase letters, numbers and single hyphens only.");
  return e;
}

export function ServicesAdmin() {
  const t = useT();
  const { data, error, reload, update } = useApiData<{ items: AdminService[] }>("/api/admin/services");
  const services = data?.items ?? null;
  const toast = useToast();
  const [editing, setEditing] = useState<{ item: AdminService | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<AdminService | null>(null);
  const [deleting, setDeleting] = useState(false);

  const replace = (s: AdminService) => update((d) => ({ items: d.items.map((x) => (x.id === s.id ? s : x)) }));

  async function move(from: number, to: number) {
    if (!services || to < 0 || to >= services.length) return;
    const next = arrayMove(services, from, to);
    update(() => ({ items: next }));
    try {
      const saved = await saveOrder<{ items: AdminService[] }>("/api/admin/services", next.map((s) => s.id));
      update(() => saved);
    } catch (err) {
      toast({ tone: "error", title: t("Order not saved"), body: errorMessage(err) });
      reload();
    }
  }

  async function toggleVisible(s: AdminService) {
    try {
      replace(await api<AdminService>(`/api/admin/services/${s.id}`, { method: "PATCH", body: { visible: !s.visible } }));
      toast({ tone: "info", title: s.visible ? t("Service hidden") : t("Service visible"), body: s.titleKa });
    } catch (err) {
      toast({ tone: "error", title: t("Could not change"), body: errorMessage(err) });
    }
  }

  async function remove(s: AdminService) {
    setDeleting(true);
    try {
      await api(`/api/admin/services/${s.id}`, { method: "DELETE" });
      update((d) => ({ items: d.items.filter((x) => x.id !== s.id) }));
      toast({ tone: "success", title: t("Service deleted"), body: s.titleKa });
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
        title={t("Services")}
        description={t("The service cards on the home page and the Services page, in this order. Each visible service also has its own page on the website. Drag or use the arrows to reorder.")}
        actions={
          <Button size="sm" onClick={() => setEditing({ item: null, key: Date.now() })}>
            <Plus aria-hidden className="size-4" />{" "}{t("New service")}</Button>
        }
      />
      <Panel>
        {error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !services ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : services.length === 0 ? (
          <EmptyState icon={Briefcase} title={t("No services")} body={t("Add the first service to show it on the website.")} />
        ) : (
          <SortableList ids={services.map((s) => s.id)} onMove={(from, to) => void move(from, to)}>
            <ol>
              {services.map((s, i) => (
                <li key={s.id} className="border-b border-line last:border-0">
                  <SortableItem id={s.id}>
                    {(handle) => (
                      <div className={cx("flex items-center gap-3 bg-card px-3 py-3 sm:gap-4 sm:px-4", !s.visible && "bg-paper/50")}>
                        <DragHandleButton {...handle} label={t("Drag to reorder {titleKa}", { titleKa: s.titleKa })} />
                        <span className="t-meta hidden w-6 shrink-0 text-center text-muted tabular-nums sm:block">{String(i + 1).padStart(2, "0")}</span>
                        {/* The gold icon the website draws on this service's card. */}
                        <div aria-hidden className={cx("glass hidden size-14 shrink-0 place-items-center rounded-[8px] sm:grid", !s.visible && "opacity-50")}>
                          <ServiceIcon slug={s.slug} index={i} className="size-7" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={cx("truncate font-medium", !s.visible && "text-muted")}>
                            {s.titleKa}
                            {!s.visible && <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[0.7rem] font-normal text-muted">{t("Hidden")}</span>}
                            {!s.titleEn && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">{t("No English")}</span>}
                            {!s.titleRu && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">{t("No Russian")}</span>}
                          </p>
                          <p className="truncate text-[0.83rem] text-muted">{s.summaryKa}</p>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <span className="max-sm:hidden">
                            <IconButton label={t("Move {titleKa} up", { titleKa: s.titleKa })} icon={ArrowUp} disabled={i === 0} onClick={() => void move(i, i - 1)} />
                          </span>
                          <span className="max-sm:hidden">
                            <IconButton label={t("Move {titleKa} down", { titleKa: s.titleKa })} icon={ArrowDown} disabled={i === services.length - 1} onClick={() => void move(i, i + 1)} />
                          </span>
                          {s.visible && (
                            <Link
                              href={`/services/${s.slug}`}
                              target="_blank"
                              className="grid size-9 place-items-center text-muted transition-colors hover:bg-paper-2 hover:text-ink"
                              aria-label={t("View {titleKa} on website (new tab)", { titleKa: s.titleKa })}
                              title={t("View on website")}
                            >
                              <ExternalLink aria-hidden className="size-4" />
                            </Link>
                          )}
                          <IconButton label={s.visible ? t("Hide {titleKa}", { titleKa: s.titleKa }) : t("Show {titleKa}", { titleKa: s.titleKa })} icon={s.visible ? Eye : EyeOff} onClick={() => void toggleVisible(s)} />
                          <IconButton viewSafe label={t("Edit {titleKa}", { titleKa: s.titleKa })} icon={Pencil} onClick={() => setEditing({ item: s, key: Date.now() })} />
                          <IconButton label={t("Delete {titleKa}", { titleKa: s.titleKa })} icon={Trash2} tone="danger" onClick={() => setToDelete(s)} />
                        </div>
                      </div>
                    )}
                  </SortableItem>
                </li>
              ))}
            </ol>
          </SortableList>
        )}
      </Panel>

      {editing && (
        <ServiceEditor
          key={editing.key}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            update((d) => ({ items: isNew ? [...d.items, saved] : d.items.map((x) => (x.id === saved.id ? saved : x)) }));
            toast({ tone: "success", title: isNew ? t("Service added") : t("Service saved"), body: saved.titleKa });
            // Stay in the editor: it now edits the saved item, so the next save updates it.
            setEditing((e) => (e ? { ...e, item: saved } : e));
          }}
        />
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete \"{titleKa}\"?", { titleKa: toDelete?.titleKa })}
        description={t("It will disappear from the website, together with its own page. Consider hiding it instead if you may need it again.")}
        confirmLabel={t("Delete service")}
        loading={deleting}
        onConfirm={() => toDelete && void remove(toDelete)}
      />
    </>
  );
}

/** Also opened from a service's own page on the website (live-edit/LiveServiceEditor). */
export function ServiceEditor({ item, onClose, onSaved }: { item: AdminService | null; onClose: () => void; onSaved: (s: AdminService, isNew: boolean) => void }) {
  const t = useT();
  const drafts = useTranslationDrafts();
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
        ? await api<AdminService>(`/api/admin/services/${item.id}`, { method: "PUT", body })
        : await api<AdminService>("/api/admin/services", { method: "POST", body });
      onSaved(saved, !item);
      setSaving(false);
    } catch (e) {
      setServer(fieldErrorsFrom(e));
      setGeneral(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <Translations drafts={drafts}>
    <>
      <Dialog
        open
        onClose={onClose}
        title={item ? t("Edit service") : t("New service")}
        description={item ? undefined : t("Fill in the Georgian texts; the other languages can follow later.")}
        size="xl"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {item ? t("Close") : t("Cancel")}
            </Button>
            <Button size="sm" loading={saving} onClick={() => void save()}>
              {item ? t("Save") : t("Add service")}
            </Button>
          </>
        }
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
          <div className="grid min-w-0 content-start gap-9">
            {general && <ServerErrors message={general} fields={server} known={KNOWN} />}

            <FormSection step={1} title={t("Service card")} description={t("The name and one short line, as they appear on the card on the home page.")}>
              <BiField label={t("Title")} required maxLength={80} ka={d.titleKa} en={d.titleEn} ru={d.titleRu} onKa={(v) => set("titleKa", v)} onEn={(v) => set("titleEn", v)} onRu={(v) => set("titleRu", v)} errorKa={err("titleKa")} errorEn={err("titleEn")} errorRu={err("titleRu")} />
              <BiField label={t("Summary")} required maxLength={200} hint={t("One short line under the name, 10 to 200 characters.")} ka={d.summaryKa} en={d.summaryEn} ru={d.summaryRu} onKa={(v) => set("summaryKa", v)} onEn={(v) => set("summaryEn", v)} onRu={(v) => set("summaryRu", v)} errorKa={err("summaryKa")} errorEn={err("summaryEn")} errorRu={err("summaryRu")} />
            </FormSection>

            <FormSection step={2} title={t("Details")} description={t("Shown on the service's own page, which is what search engines find. A few unique sentences here help it rank.")}>
              <BiField label={t("Description")} required multiline rows={4} maxLength={2000} hint={t("A few sentences about the service, at least 20 characters.")} ka={d.descriptionKa} en={d.descriptionEn} ru={d.descriptionRu} onKa={(v) => set("descriptionKa", v)} onEn={(v) => set("descriptionEn", v)} onRu={(v) => set("descriptionRu", v)} errorKa={err("descriptionKa")} errorEn={err("descriptionEn")} errorRu={err("descriptionRu")} />
              <BiField label={t("What's included")} lines multiline rows={4} hint={t("One item per line, up to 12. Each becomes a gold-bulleted point.")} ka={d.featuresKa} en={d.featuresEn} ru={d.featuresRu} onKa={(v) => set("featuresKa", v)} onEn={(v) => set("featuresEn", v)} onRu={(v) => set("featuresRu", v)} errorKa={err("featuresKa")} errorEn={err("featuresEn")} errorRu={err("featuresRu")} />
            </FormSection>

            <FormSection step={3} title={t("Address and icon")}>
              <Field label={t("Web address")} error={err("slug")} hint={t("The service's page is /services/ followed by this. Optional: made from the title when empty; if you change it later, the old address redirects to the new one. A word in it picks the gold icon (design, permit, drainage, waterproofing…).")}>
                {(a) => (
                  <div className="flex items-stretch gap-3">
                    <Input {...a} value={d.slug} placeholder={slugify(d.titleEn || d.titleKa) || t("e.g. house-construction")} onChange={(ev) => set("slug", ev.target.value.toLowerCase())} />
                    {/* The icon this address gives the card, updating while you type. */}
                    <span title={t("Card icon")} className="glass grid size-11 shrink-0 place-items-center rounded-[6px]">
                      <ServiceIcon slug={d.slug || slugify(d.titleEn || d.titleKa)} index={0} className="size-6" />
                    </span>
                  </div>
                )}
              </Field>
            </FormSection>
          </div>

          <aside className="grid content-start gap-5 self-start border-line max-lg:border-t max-lg:pt-6 lg:sticky lg:top-0">
            <CardPreview d={d} />
            <Languages d={d} drafts={drafts} />
            <div className="border border-line bg-paper/60 p-3.5">
              <Toggle checked={d.visible} onChange={(v) => set("visible", v)} label={t("Visible on website")} description={d.visible ? t("Shown on the home page, the Services page and its own page.") : t("Saved, but hidden from visitors.")} />
            </div>
          </aside>
        </div>
      </Dialog>
    </>
    </Translations>
  );
}

/** A numbered group of fields with a heading: the editor's three steps. */
function FormSection({ step, title, description, children }: { step: number; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex items-start gap-3 border-b border-line pb-3">
        <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[0.72rem] font-semibold text-card tabular-nums">
          {step}
        </span>
        <div>
          <h3 className="text-[0.95rem] leading-6 font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-[0.82rem] text-muted">{description}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/** The service card as the website draws it (Georgian texts, on the site's concrete), updating while you type. */
function CardPreview({ d }: { d: Draft }) {
  const t = useT();
  const slug = d.slug || slugify(d.titleEn || d.titleKa);
  return (
    <div>
      <p className="text-[0.75rem] font-medium tracking-[0.06em] text-muted uppercase">{t("Card preview")}</p>
      <div className="mt-2 bg-[#bdb8ad] bg-[url(/images/concrete.webp)] bg-cover p-4">
        <div lang="ka" className="glass relative mx-auto flex min-h-[12rem] max-w-[15rem] flex-col rounded-[8px] px-[1.375rem] pt-6 pb-9">
          <ServiceIcon slug={slug} index={0} />
          <p className={cx("mt-4 mb-2 text-[1rem] leading-[1.15] font-bold wrap-anywhere", d.titleKa ? "text-white" : "text-white/40")}>{d.titleKa || t("Service title")}</p>
          <p className={cx("line-clamp-4 max-w-[90%] text-[0.78rem] leading-[1.55] wrap-anywhere", d.summaryKa ? "text-[#cfcac0]" : "text-white/30")}>
            {d.summaryKa || t("One short line about the service")}
          </p>
          <span aria-hidden className="absolute right-[1.125rem] bottom-3.5 text-gold">
            →
          </span>
        </div>
      </div>
    </div>
  );
}

/** Which languages have their texts: the website falls back to Georgian where one is missing. */
function Languages({ d, drafts }: { d: Draft; drafts: TranslationDrafts }) {
  const t = useT();
  const rows = [
    { code: "KA", name: t("Georgian"), done: !!(d.titleKa.trim() && d.summaryKa.trim() && d.descriptionKa.trim()) },
    { code: "EN", name: t("English"), done: !!(d.titleEn.trim() && d.summaryEn.trim() && d.descriptionEn.trim()) },
    { code: "RU", name: t("Russian"), done: !!(d.titleRu.trim() && d.summaryRu.trim() && d.descriptionRu.trim()) },
    ...drafts.languages.map((l) => ({
      code: l.shortLabel,
      name: languageName(l, t),
      done: (["title", "summary", "description"] as const).every((k) => {
        const base = baseText(l.baseLocale, { ka: d[`${k}Ka`], en: d[`${k}En`], ru: d[`${k}Ru`] });
        return base !== null && !!drafts.get(l.code, base);
      }),
    })),
  ];
  return (
    <div>
      <p className="text-[0.75rem] font-medium tracking-[0.06em] text-muted uppercase">{t("Languages")}</p>
      <ul className="mt-2 flex flex-wrap gap-2 text-[0.8rem]">
        {rows.map((r) => (
          <li
            key={r.code}
            title={r.done ? t("{name}: complete", { name: r.name }) : t("{name}: title, summary or description missing", { name: r.name })}
            className={cx("flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1.5", r.done ? "border-ok/30 bg-ok-soft text-ink" : "border-line-strong text-muted")}
          >
            <span className={cx("grid size-4 place-items-center rounded-full", r.done ? "bg-ok text-white" : "border border-line-strong")}>
              {r.done && <Check aria-hidden className="size-2.5" strokeWidth={3.5} />}
            </span>
            <span className="font-semibold">{r.code}</span>
            <span className="sr-only">{r.done ? t("{name}: complete", { name: r.name }) : t("{name}: title, summary or description missing", { name: r.name })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KNOWN = new Set(["slug", "titleKa", "titleEn", "titleRu", "summaryKa", "summaryEn", "summaryRu", "descriptionKa", "descriptionEn", "descriptionRu", "featuresKa", "featuresEn", "featuresRu", "imageId", "visible"]);
