"use client";

import { useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, Briefcase, Check, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { DragHandleButton, LoadError, ServerErrors, without } from "@/components/admin/parts";
import { EmptyState, IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Toggle } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, fieldErrorsFrom, orNull, saveOrder, type AdminService, type ApiImage, type ServiceInput } from "@/lib/api";
import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { cx, slugify } from "@/lib/format";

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
  image: ApiImage | null;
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
  image: null,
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
  image: s.image,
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
    imageId: d.image?.id ?? "",
    visible: d.visible,
  };
}

function featureError(text: string) {
  const l = lines(text);
  if (l.length > 12) return "At most 12 items.";
  if (l.some((x) => x.length > 100)) return "Each item: at most 100 characters.";
  return undefined;
}

function validate(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  const len = (v: string) => v.trim().length;
  if (len(d.titleKa) < 3) e.titleKa = "At least 3 characters.";
  else if (len(d.titleKa) > 80) e.titleKa = "At most 80 characters.";
  if (len(d.titleEn) > 80) e.titleEn = "At most 80 characters.";
  if (len(d.titleRu) > 80) e.titleRu = "At most 80 characters.";
  if (len(d.summaryKa) < 10) e.summaryKa = "Add a short summary (10+ characters).";
  else if (len(d.summaryKa) > 200) e.summaryKa = "At most 200 characters.";
  if (len(d.summaryEn) > 200) e.summaryEn = "At most 200 characters.";
  if (len(d.summaryRu) > 200) e.summaryRu = "At most 200 characters.";
  if (len(d.descriptionKa) < 20) e.descriptionKa = "Describe the service (20+ characters).";
  else if (len(d.descriptionKa) > 2000) e.descriptionKa = "At most 2000 characters.";
  if (len(d.descriptionEn) > 2000) e.descriptionEn = "At most 2000 characters.";
  if (len(d.descriptionRu) > 2000) e.descriptionRu = "At most 2000 characters.";
  const fk = featureError(d.featuresKa);
  const fe = featureError(d.featuresEn);
  const fr = featureError(d.featuresRu);
  if (fk) e.featuresKa = fk;
  if (fe) e.featuresEn = fe;
  if (fr) e.featuresRu = fr;
  if (d.slug.trim() && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug.trim())) e.slug = "Lowercase letters, numbers and single hyphens only.";
  if (!d.image) e.image = "Choose an image.";
  return e;
}

export function ServicesAdmin() {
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
      toast({ tone: "error", title: "Order not saved", body: errorMessage(err) });
      reload();
    }
  }

  async function toggleVisible(s: AdminService) {
    try {
      replace(await api<AdminService>(`/api/admin/services/${s.id}`, { method: "PATCH", body: { visible: !s.visible } }));
      toast({ tone: "info", title: s.visible ? "Service hidden" : "Service visible", body: s.titleKa });
    } catch (err) {
      toast({ tone: "error", title: "Could not change", body: errorMessage(err) });
    }
  }

  async function remove(s: AdminService) {
    setDeleting(true);
    try {
      await api(`/api/admin/services/${s.id}`, { method: "DELETE" });
      update((d) => ({ items: d.items.filter((x) => x.id !== s.id) }));
      toast({ tone: "success", title: "Service deleted", body: s.titleKa });
      setToDelete(null);
    } catch (err) {
      toast({ tone: "error", title: "Could not delete", body: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Services"
        description="The service cards on the home page and the Services page, in this order. Drag or use the arrows to reorder."
        actions={
          <Button size="sm" onClick={() => setEditing({ item: null, key: Date.now() })}>
            <Plus aria-hidden className="size-4" /> New service
          </Button>
        }
      />
      <Panel>
        {error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !services ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : services.length === 0 ? (
          <EmptyState icon={Briefcase} title="No services" body="Add the first service to show it on the website." />
        ) : (
          <SortableList ids={services.map((s) => s.id)} onMove={(from, to) => void move(from, to)}>
            <ol>
              {services.map((s, i) => (
                <li key={s.id} className="border-b border-line last:border-0">
                  <SortableItem id={s.id}>
                    {(handle) => (
                      <div className={cx("flex items-center gap-3 bg-card px-3 py-3 sm:gap-4 sm:px-4", !s.visible && "bg-paper/50")}>
                        <DragHandleButton {...handle} label={`Drag to reorder ${s.titleKa}`} />
                        <span className="t-meta hidden w-6 shrink-0 text-center text-muted tabular-nums sm:block">{String(i + 1).padStart(2, "0")}</span>
                        {/* The gold icon the website draws on this service's card. */}
                        <div aria-hidden className={cx("glass hidden size-14 shrink-0 place-items-center rounded-[8px] sm:grid", !s.visible && "opacity-50")}>
                          <ServiceIcon slug={s.slug} index={i} className="size-7" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={cx("truncate font-medium", !s.visible && "text-muted")}>
                            {s.titleKa}
                            {!s.visible && <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[0.7rem] font-normal text-muted">Hidden</span>}
                            {!s.titleEn && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">No English</span>}
                            {!s.titleRu && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">No Russian</span>}
                          </p>
                          <p className="truncate text-[0.83rem] text-muted">{s.summaryKa}</p>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <span className="max-sm:hidden">
                            <IconButton label={`Move ${s.titleKa} up`} icon={ArrowUp} disabled={i === 0} onClick={() => void move(i, i - 1)} />
                          </span>
                          <span className="max-sm:hidden">
                            <IconButton label={`Move ${s.titleKa} down`} icon={ArrowDown} disabled={i === services.length - 1} onClick={() => void move(i, i + 1)} />
                          </span>
                          <IconButton label={s.visible ? `Hide ${s.titleKa}` : `Show ${s.titleKa}`} icon={s.visible ? Eye : EyeOff} onClick={() => void toggleVisible(s)} />
                          <IconButton viewSafe label={`Edit ${s.titleKa}`} icon={Pencil} onClick={() => setEditing({ item: s, key: Date.now() })} />
                          <IconButton label={`Delete ${s.titleKa}`} icon={Trash2} tone="danger" onClick={() => setToDelete(s)} />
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
            toast({ tone: "success", title: isNew ? "Service added" : "Service saved", body: saved.titleKa });
            // Stay in the editor: it now edits the saved item, so the next save updates it.
            setEditing((e) => (e ? { ...e, item: saved } : e));
          }}
        />
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={`Delete "${toDelete?.titleKa}"?`}
        description="It will disappear from the Services page. Consider hiding it instead if you may need it again."
        confirmLabel="Delete service"
        loading={deleting}
        onConfirm={() => toDelete && void remove(toDelete)}
      />
    </>
  );
}

function ServiceEditor({ item, onClose, onSaved }: { item: AdminService | null; onClose: () => void; onSaved: (s: AdminService, isNew: boolean) => void }) {
  const [d, setD] = useState<Draft>(() => (item ? toDraft(item) : blank()));
  const [show, setShow] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const local = validate(d);
  const err = (k: string) => (show ? local[k] : undefined) ?? server[k] ?? (k === "image" ? server.imageId : undefined);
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
    <>
      <Dialog
        open={!picker}
        onClose={onClose}
        title={item ? "Edit service" : "New service"}
        description={item ? undefined : "Fill in the Georgian texts; English and Russian can follow later."}
        size="xl"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {item ? "Close" : "Cancel"}
            </Button>
            <Button size="sm" loading={saving} onClick={() => void save()}>
              {item ? "Save" : "Add service"}
            </Button>
          </>
        }
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
          <div className="grid min-w-0 content-start gap-9">
            {general && <ServerErrors message={general} fields={server} known={KNOWN} />}

            <FormSection step={1} title="Service card" description="The name and one short line, as they appear on the card on the home page.">
              <BiField label="Title" required maxLength={80} ka={d.titleKa} en={d.titleEn} ru={d.titleRu} onKa={(v) => set("titleKa", v)} onEn={(v) => set("titleEn", v)} onRu={(v) => set("titleRu", v)} errorKa={err("titleKa")} errorEn={err("titleEn")} errorRu={err("titleRu")} />
              <BiField label="Summary" required maxLength={200} hint="One short line under the name, 10 to 200 characters." ka={d.summaryKa} en={d.summaryEn} ru={d.summaryRu} onKa={(v) => set("summaryKa", v)} onEn={(v) => set("summaryEn", v)} onRu={(v) => set("summaryRu", v)} errorKa={err("summaryKa")} errorEn={err("summaryEn")} errorRu={err("summaryRu")} />
            </FormSection>

            <FormSection step={2} title="Details" description="Shown when a visitor opens the card, and on the Services page.">
              <BiField label="Description" required multiline rows={4} maxLength={2000} hint="A few sentences about the service, at least 20 characters." ka={d.descriptionKa} en={d.descriptionEn} ru={d.descriptionRu} onKa={(v) => set("descriptionKa", v)} onEn={(v) => set("descriptionEn", v)} onRu={(v) => set("descriptionRu", v)} errorKa={err("descriptionKa")} errorEn={err("descriptionEn")} errorRu={err("descriptionRu")} />
              <BiField label="What's included" multiline rows={4} hint="One item per line, up to 12. Each becomes a gold-bulleted point." ka={d.featuresKa} en={d.featuresEn} ru={d.featuresRu} onKa={(v) => set("featuresKa", v)} onEn={(v) => set("featuresEn", v)} onRu={(v) => set("featuresRu", v)} errorKa={err("featuresKa")} errorEn={err("featuresEn")} errorRu={err("featuresRu")} />
            </FormSection>

            <FormSection step={3} title="Address, icon and image">
              <Field label="Web address" error={err("slug")} hint="Optional: made from the title when empty. A word in it picks the gold icon (design, permit, drainage, waterproofing…).">
                {(a) => (
                  <div className="flex items-stretch gap-3">
                    <Input {...a} value={d.slug} placeholder={slugify(d.titleEn || d.titleKa) || "e.g. house-construction"} onChange={(ev) => set("slug", ev.target.value.toLowerCase())} />
                    {/* The icon this address gives the card, updating while you type. */}
                    <span title="Card icon" className="glass grid size-11 shrink-0 place-items-center rounded-[6px]">
                      <ServiceIcon slug={d.slug || slugify(d.titleEn || d.titleKa)} index={0} className="size-6" />
                    </span>
                  </div>
                )}
              </Field>
              <div>
                <p className="text-[0.82rem] font-medium text-ink-soft">
                  Image <span aria-hidden className="text-muted">*</span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setPicker(true)}
                    aria-label={d.image ? "Change image" : "Choose image"}
                    className={cx(
                      "group relative grid aspect-[4/3] w-40 shrink-0 place-items-center overflow-hidden border bg-paper-2/50 text-muted transition-colors hover:border-ink hover:text-ink",
                      d.image ? "border-line" : "border-dashed border-line-strong",
                      err("image") && "border-danger text-danger",
                    )}
                  >
                    {d.image ? (
                      <Img src={d.image.src} alt="" sizes="160px" />
                    ) : (
                      <span className="grid justify-items-center gap-1.5 text-[0.78rem]">
                        <ImagePlus aria-hidden className="size-5" />
                        Choose image
                      </span>
                    )}
                  </button>
                  <div className="grid max-w-[16rem] gap-2">
                    <p className="text-[0.8rem] text-muted">Kept with the service for sharing and future layouts; the cards themselves show the gold icon.</p>
                    {d.image && (
                      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setPicker(true)}>
                        <ImagePlus aria-hidden className="size-4" /> Change
                      </Button>
                    )}
                  </div>
                </div>
                {err("image") && (
                  <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                    {err("image")}
                  </p>
                )}
              </div>
            </FormSection>
          </div>

          <aside className="grid content-start gap-5 self-start border-line max-lg:border-t max-lg:pt-6 lg:sticky lg:top-0">
            <CardPreview d={d} />
            <Languages d={d} />
            <div className="border border-line bg-paper/60 p-3.5">
              <Toggle checked={d.visible} onChange={(v) => set("visible", v)} label="Visible on website" description={d.visible ? "Shown on the home page and the Services page." : "Saved, but hidden from visitors."} />
            </div>
          </aside>
        </div>
      </Dialog>
      <ImagePicker open={picker} onClose={() => setPicker(false)} initial={d.image ? [d.image] : []} onSelect={([img]) => img && set("image", img)} title="Choose a service image" />
    </>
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
  const slug = d.slug || slugify(d.titleEn || d.titleKa);
  return (
    <div>
      <p className="text-[0.75rem] font-medium tracking-[0.06em] text-muted uppercase">Card preview</p>
      <div className="mt-2 bg-[#bdb8ad] bg-[url(/images/concrete.webp)] bg-cover p-4">
        <div lang="ka" className="glass relative mx-auto flex min-h-[12rem] max-w-[15rem] flex-col rounded-[8px] px-[1.375rem] pt-6 pb-9">
          <ServiceIcon slug={slug} index={0} />
          <p className={cx("mt-4 mb-2 text-[1rem] leading-[1.15] font-bold wrap-anywhere", d.titleKa ? "text-white" : "text-white/40")}>{d.titleKa || "Service title"}</p>
          <p className={cx("line-clamp-4 max-w-[90%] text-[0.78rem] leading-[1.55] wrap-anywhere", d.summaryKa ? "text-[#cfcac0]" : "text-white/30")}>
            {d.summaryKa || "One short line about the service"}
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
function Languages({ d }: { d: Draft }) {
  const rows = [
    { code: "KA", name: "Georgian", done: !!(d.titleKa.trim() && d.summaryKa.trim() && d.descriptionKa.trim()) },
    { code: "EN", name: "English", done: !!(d.titleEn.trim() && d.summaryEn.trim() && d.descriptionEn.trim()) },
    { code: "RU", name: "Russian", done: !!(d.titleRu.trim() && d.summaryRu.trim() && d.descriptionRu.trim()) },
  ];
  return (
    <div>
      <p className="text-[0.75rem] font-medium tracking-[0.06em] text-muted uppercase">Languages</p>
      <ul className="mt-2 flex flex-wrap gap-2 text-[0.8rem]">
        {rows.map((r) => (
          <li
            key={r.code}
            title={r.done ? `${r.name}: complete` : `${r.name}: title, summary or description missing`}
            className={cx("flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1.5", r.done ? "border-ok/30 bg-ok-soft text-ink" : "border-line-strong text-muted")}
          >
            <span className={cx("grid size-4 place-items-center rounded-full", r.done ? "bg-ok text-white" : "border border-line-strong")}>
              {r.done && <Check aria-hidden className="size-2.5" strokeWidth={3.5} />}
            </span>
            <span className="font-semibold">{r.code}</span>
            <span className="sr-only">{r.done ? `${r.name}: complete` : `${r.name}: title, summary or description missing`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KNOWN = new Set(["slug", "titleKa", "titleEn", "titleRu", "summaryKa", "summaryEn", "summaryRu", "descriptionKa", "descriptionEn", "descriptionRu", "featuresKa", "featuresEn", "featuresRu", "imageId", "image", "visible"]);
