"use client";

import { useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, Eye, EyeOff, GalleryHorizontalEnd, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { DragHandleButton, LoadError, ServerErrors, without } from "@/components/admin/parts";
import { EmptyState, IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Toggle } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, fieldErrorsFrom, MAX_SLIDES, orNull, saveOrder, type AdminSlide, type ApiImage, type PageSummary, type SlideInput } from "@/lib/api";
import { cx } from "@/lib/format";
import { Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";

type Draft = {
  image: ApiImage | null;
  headingKa: string;
  headingEn: string;
  headingRu: string;
  textKa: string;
  textEn: string;
  textRu: string;
  ctaLabelKa: string;
  ctaLabelEn: string;
  ctaLabelRu: string;
  ctaUrl: string;
  isPublished: boolean;
};

const blank = (): Draft => ({ image: null, headingKa: "", headingEn: "", headingRu: "", textKa: "", textEn: "", textRu: "", ctaLabelKa: "", ctaLabelEn: "", ctaLabelRu: "", ctaUrl: "", isPublished: true });
const toDraft = (s: AdminSlide): Draft => ({
  image: s.image,
  headingKa: s.headingKa,
  headingEn: s.headingEn ?? "",
  headingRu: s.headingRu ?? "",
  textKa: s.textKa,
  textEn: s.textEn ?? "",
  textRu: s.textRu ?? "",
  ctaLabelKa: s.ctaLabelKa,
  ctaLabelEn: s.ctaLabelEn ?? "",
  ctaLabelRu: s.ctaLabelRu ?? "",
  ctaUrl: s.ctaUrl,
  isPublished: s.isPublished,
});
const toInput = (d: Draft): SlideInput => ({
  imageId: d.image?.id ?? "",
  headingKa: d.headingKa.trim(),
  headingEn: orNull(d.headingEn),
  headingRu: orNull(d.headingRu),
  textKa: d.textKa.trim(),
  textEn: orNull(d.textEn),
  textRu: orNull(d.textRu),
  ctaLabelKa: d.ctaLabelKa.trim(),
  ctaLabelEn: orNull(d.ctaLabelEn),
  ctaLabelRu: orNull(d.ctaLabelRu),
  ctaUrl: d.ctaUrl.trim(),
  isPublished: d.isPublished,
});

const LINK = /^(\/(?!\/)\S*|https:\/\/[^\s/]+\.\S+)$/;

function validate(d: Draft, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  const len = (v: string) => v.trim().length;
  if (!d.image) e.image = t("Choose an image.");
  if (!len(d.headingKa)) e.headingKa = t("Heading is required.");
  else if (len(d.headingKa) > 120) e.headingKa = t("At most 120 characters.");
  if (len(d.headingEn) > 120) e.headingEn = t("At most 120 characters.");
  if (len(d.headingRu) > 120) e.headingRu = t("At most 120 characters.");
  if (len(d.textKa) > 300) e.textKa = t("At most 300 characters.");
  if (len(d.textEn) > 300) e.textEn = t("At most 300 characters.");
  if (len(d.textRu) > 300) e.textRu = t("At most 300 characters.");
  if (len(d.ctaLabelKa) > 40) e.ctaLabelKa = t("At most 40 characters.");
  if (len(d.ctaLabelEn) > 40) e.ctaLabelEn = t("At most 40 characters.");
  if (len(d.ctaLabelRu) > 40) e.ctaLabelRu = t("At most 40 characters.");
  const url = d.ctaUrl.trim();
  if (url && !LINK.test(url)) e.ctaUrl = t("Use a site path like /services or an address starting with https://.");
  else if (!len(d.ctaLabelKa) !== !url) e[url ? "ctaLabelKa" : "ctaUrl"] = t("Give the button both a label and a link, or leave both empty.");
  return e;
}

const KNOWN = new Set(["imageId", "image", "headingKa", "headingEn", "headingRu", "textKa", "textEn", "textRu", "ctaLabelKa", "ctaLabelEn", "ctaLabelRu", "ctaUrl", "isPublished"]);

export function SlidesAdmin() {
  const t = useT();
  const { data, error, reload, update } = useApiData<{ items: AdminSlide[] }>("/api/admin/slides");
  const slides = data?.items ?? null;
  const toast = useToast();
  const [editing, setEditing] = useState<{ item: AdminSlide | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<AdminSlide | null>(null);
  const [deleting, setDeleting] = useState(false);
  const full = (slides?.length ?? 0) >= MAX_SLIDES;

  async function move(from: number, to: number) {
    if (!slides || to < 0 || to >= slides.length) return;
    const next = arrayMove(slides, from, to);
    update(() => ({ items: next }));
    try {
      const saved = await saveOrder<{ items: AdminSlide[] }>("/api/admin/slides", next.map((s) => s.id));
      update(() => saved);
    } catch (err) {
      toast({ tone: "error", title: t("Order not saved"), body: errorMessage(err) });
      reload();
    }
  }

  async function togglePublished(s: AdminSlide) {
    try {
      const saved = await api<AdminSlide>(`/api/admin/slides/${s.id}`, { method: "PATCH", body: { isPublished: !s.isPublished } });
      update((d) => ({ items: d.items.map((x) => (x.id === saved.id ? saved : x)) }));
      toast({ tone: "info", title: s.isPublished ? t("Slide hidden") : t("Slide published"), body: s.headingKa });
    } catch (err) {
      toast({ tone: "error", title: t("Could not change"), body: errorMessage(err) });
    }
  }

  async function remove(s: AdminSlide) {
    setDeleting(true);
    try {
      await api(`/api/admin/slides/${s.id}`, { method: "DELETE" });
      update((d) => ({ items: d.items.filter((x) => x.id !== s.id) }));
      toast({ tone: "success", title: t("Slide deleted"), body: s.headingKa });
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
        title={t("Slides")}
        description={t("Photo slides, shown in this order wherever a page has a Slides section (Pages › a page › Add section › Slides). Up to {MAX_SLIDES} slides; only published ones are shown. The photos behind the home page opening are chosen in Pages › Home › Home opening.", { MAX_SLIDES })}
        actions={
          <Button size="sm" disabled={!slides || full} onClick={() => setEditing({ item: null, key: Date.now() })} title={full ? t("The slider holds at most {MAX_SLIDES} slides", { MAX_SLIDES }) : undefined}>
            <Plus aria-hidden className="size-4" />{" "}{t("New slide")}</Button>
        }
      />
      <HeroPhotosNote />
      <Panel
        title={slides ? t("{count} of {MAX_SLIDES} slides", { count: slides.length, MAX_SLIDES }) : t("Slides")}
        action={full ? <span className="text-[0.8rem] text-muted">{t("Full. Delete a slide to add another.")}</span> : undefined}
      >
        {error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !slides ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : slides.length === 0 ? (
          <EmptyState icon={GalleryHorizontalEnd} title={t("No slides yet")} body={t("Add the first slide: a wide photo with a short heading.")} />
        ) : (
          <SortableList ids={slides.map((s) => s.id)} onMove={(from, to) => void move(from, to)}>
            <ol>
              {slides.map((s, i) => (
                <li key={s.id} className="border-b border-line last:border-0">
                  <SortableItem id={s.id}>
                    {(handle) => (
                      <div className={cx("flex items-center gap-3 bg-card px-3 py-3 sm:gap-4 sm:px-4", !s.isPublished && "bg-paper/50")}>
                        <DragHandleButton {...handle} label={t("Drag to reorder slide {value}", { value: i + 1 })} />
                        <div className={cx("relative aspect-[16/9] w-20 shrink-0 overflow-hidden sm:w-28", !s.isPublished && "opacity-50")}>
                          <Img src={s.image.src} alt="" sizes="112px" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={cx("truncate font-medium", !s.isPublished && "text-muted")}>
                            {s.headingKa}
                            {!s.isPublished && <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[0.7rem] font-normal text-muted">{t("Hidden")}</span>}
                            {!s.headingEn && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">{t("No English")}</span>}
                            {!s.headingRu && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] font-normal text-warn">{t("No Russian")}</span>}
                          </p>
                          <p className="truncate text-[0.83rem] text-muted">{s.ctaUrl ? t("Button: {ctaLabelKa} → {ctaUrl}", { ctaLabelKa: s.ctaLabelKa, ctaUrl: s.ctaUrl }) : s.textKa || t("No button")}</p>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <span className="max-sm:hidden">
                            <IconButton label={t("Move slide {value} up", { value: i + 1 })} icon={ArrowUp} disabled={i === 0} onClick={() => void move(i, i - 1)} />
                          </span>
                          <span className="max-sm:hidden">
                            <IconButton label={t("Move slide {value} down", { value: i + 1 })} icon={ArrowDown} disabled={i === slides.length - 1} onClick={() => void move(i, i + 1)} />
                          </span>
                          <IconButton label={s.isPublished ? t("Hide slide {value}", { value: i + 1 }) : t("Publish slide {value}", { value: i + 1 })} icon={s.isPublished ? Eye : EyeOff} onClick={() => void togglePublished(s)} />
                          <IconButton viewSafe label={t("Edit slide {value}", { value: i + 1 })} icon={Pencil} onClick={() => setEditing({ item: s, key: Date.now() })} />
                          <IconButton label={t("Delete slide {value}", { value: i + 1 })} icon={Trash2} tone="danger" onClick={() => setToDelete(s)} />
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
        <SlideEditor
          key={editing.key}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            update((d) => ({ items: isNew ? [...d.items, saved] : d.items.map((x) => (x.id === saved.id ? saved : x)) }));
            toast({ tone: "success", title: isNew ? t("Slide added") : t("Slide saved"), body: saved.headingKa });
            // Stay in the editor: it now edits the saved item, so the next save updates it.
            setEditing((e) => (e ? { ...e, item: saved } : e));
          }}
        />
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete this slide?")}
        description={t("\"{value}\" will be removed from the homepage. The photo stays in the media library.", { value: toDelete?.headingKa ?? "" })}
        confirmLabel={t("Delete slide")}
        loading={deleting}
        onConfirm={() => toDelete && void remove(toDelete)}
      />
    </>
  );
}

function SlideEditor({ item, onClose, onSaved }: { item: AdminSlide | null; onClose: () => void; onSaved: (s: AdminSlide, isNew: boolean) => void }) {
  const t = useT();
  const drafts = useTranslationDrafts();
  const [d, setD] = useState<Draft>(() => (item ? toDraft(item) : blank()));
  const [show, setShow] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const local = validate(d, t);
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
      await drafts.save(body);
      const saved = item
        ? await api<AdminSlide>(`/api/admin/slides/${item.id}`, { method: "PUT", body })
        : await api<AdminSlide>("/api/admin/slides", { method: "POST", body });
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
        open={!picker}
        onClose={onClose}
        title={item ? t("Edit slide") : t("New slide")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {item ? t("Close") : t("Cancel")}
            </Button>
            <Button size="sm" loading={saving} onClick={() => void save()}>
              {item ? t("Save") : t("Add slide")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {general && <ServerErrors message={general} fields={server} known={KNOWN} />}
          <div>
            <p className="text-[0.82rem] font-medium text-ink-soft">{t("Image")}{" "}<span className="text-accent-fg">*</span>
            </p>
            <p className="mt-0.5 text-[0.8rem] text-muted">{t("A wide photo, at least 1920 pixels across.")}</p>
            <div className="mt-2 flex items-end gap-4">
              <div className="relative aspect-[16/9] w-48 overflow-hidden border border-line bg-paper-2">{d.image && <Img src={d.image.src} alt={t("Selected slide image")} sizes="192px" />}</div>
              <Button type="button" variant="outline" size="sm" onClick={() => setPicker(true)}>
                <ImagePlus aria-hidden className="size-4" /> {d.image ? t("Change") : t("Choose image")}
              </Button>
            </div>
            {err("image") && (
              <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                {err("image")}
              </p>
            )}
          </div>
          <BiField label={t("Heading")} required maxLength={120} ka={d.headingKa} en={d.headingEn} ru={d.headingRu} onKa={(v) => set("headingKa", v)} onEn={(v) => set("headingEn", v)} onRu={(v) => set("headingRu", v)} errorKa={err("headingKa")} errorEn={err("headingEn")} errorRu={err("headingRu")} />
          <BiField label={t("Text")} multiline rows={3} maxLength={300} hint={t("Optional")} ka={d.textKa} en={d.textEn} ru={d.textRu} onKa={(v) => set("textKa", v)} onEn={(v) => set("textEn", v)} onRu={(v) => set("textRu", v)} errorKa={err("textKa")} errorEn={err("textEn")} errorRu={err("textRu")} />
          <BiField label={t("Button label")} maxLength={40} hint={t("Optional")} ka={d.ctaLabelKa} en={d.ctaLabelEn} ru={d.ctaLabelRu} onKa={(v) => set("ctaLabelKa", v)} onEn={(v) => set("ctaLabelEn", v)} onRu={(v) => set("ctaLabelRu", v)} errorKa={err("ctaLabelKa")} errorEn={err("ctaLabelEn")} errorRu={err("ctaLabelRu")} />
          <Field label={t("Button link")} error={err("ctaUrl")} hint={t("A site path like /services, or an address starting with https://. Empty = no button.")}>
            {(a) => <Input {...a} value={d.ctaUrl} placeholder={t("/services")} onChange={(ev) => set("ctaUrl", ev.target.value)} />}
          </Field>
          <Toggle checked={d.isPublished} onChange={(v) => set("isPublished", v)} label={t("Published")} description={t("Show this slide in Slides sections.")} />
        </div>
      </Dialog>
      <ImagePicker open={picker} onClose={() => setPicker(false)} initial={d.image ? [d.image] : []} onSelect={([img]) => img && set("image", img)} title={t("Choose a slide image")} />
    </>
    </Translations>
  );
}

/**
 * The photos behind the home page opening live in its section (Pages › Home › Home opening); admins
 * looking for them here get a direct way there.
 */
function HeroPhotosNote() {
  const t = useT();
  const { data } = useApiData<{ items: PageSummary[] }>("/api/admin/pages");
  const home = data?.items.find((p) => p.kind === "system" && p.systemKey === "home");
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-2/60 px-4 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[0.9rem] font-medium text-ink">{t("Home page opening photos")}</p>
        <p className="mt-0.5 text-[0.82rem] text-muted">{t("The large photos at the top of the home page. Change any of them, add new ones (up to 10) or change their order.")}</p>
      </div>
      {home && (
        <ButtonLink href={`/admin/pages/${home.id}/edit`} variant="outline" size="sm">
          <ImagePlus aria-hidden className="size-4" />{" "}{t("Edit opening photos")}
        </ButtonLink>
      )}
    </div>
  );
}
