"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, Copy, ExternalLink, GripVertical, Plus, Trash2 } from "lucide-react";
import { ReadOnlyFieldset } from "@/components/admin/access";
import { BiField } from "@/components/admin/BiField";
import { ElementStylesPanel, pageParts, sectionParts } from "@/components/admin/ElementStylesPanel";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { publicPathOf } from "@/components/admin/PagesAdmin";
import {
  FIXED_SECTION_NOTE,
  SectionChooserList,
  sectionName,
  type SectionPreset,
  allowedMove,
  applyPicked,
  fromBlock,
  lockedTop,
  newKey,
  newSection,
  pickerInitial as initialFor,
  sectionFields,
  toBlockInput,
  validateSection,
  type PickTarget,
  type Section,
  type SectionType,
} from "@/components/admin/PageSections";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { PageColorsPanel, SectionStylePanel } from "@/components/admin/StyleControls";
import { HistoryButton, PageHistory, RestoreNoticeBox } from "@/components/admin/PageHistory";
import { SeoPanel, blankSeo, seoDraftFrom, seoInputFrom, validateSeo, type SeoDraft } from "@/components/admin/SeoPanel";
import { IconButton, PageHeader } from "@/components/admin/ui";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, ApiError, errorsFrom, type AdminPage, type ApiImage, type LoadedVersion, type PageInput, type RestoreNotice } from "@/lib/api";
import { slugify } from "@/lib/format";
import { applyLoaded, loadedSaveFields } from "@/lib/page-history";
import { DEFAULT_PAGE_STYLE, cleanPageStyle, patchElement, type PageStyle } from "@/lib/style";
import { Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";

type MenuDraft = {
  labelKa: string;
  labelEn: string;
  labelRu: string;
  header: { show: boolean; position: string };
  footer: { show: boolean; position: string };
};

type Draft = { slug: string; titleKa: string; titleEn: string; titleRu: string; eyebrowKa: string; eyebrowEn: string; eyebrowRu: string; headlineKa: string; headlineEn: string; headlineRu: string; introKa: string; introEn: string; introRu: string; isPublished: boolean; sections: Section[]; menu: MenuDraft; style: PageStyle; seo: SeoDraft; /** The loaded history entry this draft came from, if any. */ restoredFrom: string | null };

const blankMenu = (): MenuDraft => ({ labelKa: "", labelEn: "", labelRu: "", header: { show: false, position: "" }, footer: { show: false, position: "" } });
const blank = (): Draft => ({ slug: "", titleKa: "", titleEn: "", titleRu: "", eyebrowKa: "", eyebrowEn: "", eyebrowRu: "", headlineKa: "", headlineEn: "", headlineRu: "", introKa: "", introEn: "", introRu: "", isPublished: false, sections: [], menu: blankMenu(), style: { ...DEFAULT_PAGE_STYLE }, seo: blankSeo(), restoredFrom: null });

function fromPage(p: AdminPage): Draft {
  const m = p.menu;
  return {
    slug: p.slug,
    titleKa: p.titleKa,
    titleEn: p.titleEn ?? "",
    titleRu: p.titleRu ?? "",
    eyebrowKa: p.eyebrowKa ?? "",
    eyebrowEn: p.eyebrowEn ?? "",
    eyebrowRu: p.eyebrowRu ?? "",
    headlineKa: p.headlineKa ?? "",
    headlineEn: p.headlineEn ?? "",
    headlineRu: p.headlineRu ?? "",
    introKa: p.introKa,
    introEn: p.introEn ?? "",
    introRu: p.introRu ?? "",
    isPublished: p.isPublished,
    sections: p.blocks.map(fromBlock),
    style: cleanPageStyle(p.style),
    seo: seoDraftFrom(p.seo),
    restoredFrom: null,
    menu: m
      ? {
          labelKa: m.labelKa ?? "",
          labelEn: m.labelEn ?? "",
          labelRu: m.labelRu ?? "",
          header: { show: m.header.show, position: m.header.position ? String(m.header.position) : "" },
          footer: { show: m.footer.show, position: m.footer.position ? String(m.footer.position) : "" },
        }
      : blankMenu(),
  };
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);
const position = (v: string) => (v.trim() ? Number(v) : null);

function toInput(d: Draft): PageInput {
  return {
    slug: d.slug,
    titleKa: d.titleKa.trim(),
    titleEn: orNull(d.titleEn),
    titleRu: orNull(d.titleRu),
    eyebrowKa: orNull(d.eyebrowKa),
    eyebrowEn: orNull(d.eyebrowEn),
    eyebrowRu: orNull(d.eyebrowRu),
    headlineKa: orNull(d.headlineKa),
    headlineEn: orNull(d.headlineEn),
    headlineRu: orNull(d.headlineRu),
    introKa: d.introKa.trim(),
    introEn: orNull(d.introEn),
    introRu: orNull(d.introRu),
    isPublished: d.isPublished,
    blocks: d.sections.map(toBlockInput),
    style: d.style,
    seo: seoInputFrom(d.seo),
    menu: {
      labelKa: orNull(d.menu.labelKa),
      labelEn: orNull(d.menu.labelEn),
      labelRu: orNull(d.menu.labelRu),
      header: { show: d.menu.header.show, position: d.menu.header.show ? position(d.menu.header.position) : null },
      footer: { show: d.menu.footer.show, position: d.menu.footer.show ? position(d.menu.footer.position) : null },
    },
    // The search-engine fields above always go; only the restore source comes from a load.
    ...loadedSaveFields({ restoredFrom: d.restoredFrom }),
  };
}

function validate(d: Draft, isSystem: boolean, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.titleKa.trim()) e.titleKa = t("Georgian title is required.");
  if (!isSystem && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug)) e.slug = t("Use lowercase Latin letters, numbers and single hyphens.");
  d.sections.forEach((b, i) => validateSection(b, i, e, t));
  for (const where of ["header", "footer"] as const) {
    const p = d.menu[where].position.trim();
    if (d.menu[where].show && p && !/^[1-9]\d?$/.test(p)) e[`menu.${where}.position`] = t("Use a number from 1 to 12, or leave empty.");
  }
  Object.assign(e, validateSeo(d.seo, t));
  return e;
}

export function PageForm({ pageId }: { pageId?: string }) {
  const t = useT();
  const drafts = useTranslationDrafts();
  const router = useRouter();
  const toast = useToast();
  const isNew = !pageId;
  const { data: loaded, error: loadError, update: replaceLoaded } = useApiData<AdminPage>(pageId ? `/api/admin/pages/${pageId}` : null);

  const [draft, setDraft] = useState<Draft>(blank);
  const [baseline, setBaseline] = useState(() => JSON.stringify(blank()));
  const [adopted, setAdopted] = useState<AdminPage | undefined>(undefined);
  if (loaded && adopted !== loaded) {
    const d = fromPage(loaded);
    setAdopted(loaded);
    setDraft(d);
    setBaseline(JSON.stringify(d));
  }

  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // What loading a version left out; shown until the next save or load.
  const [notice, setNotice] = useState<RestoreNotice | null>(null);

  const isSystem = adopted?.kind === "system";
  // Home: its opening section has the texts at the top, so the page's own headline, small line and
  // intro are never drawn (BuiltInPage). They are left out here too, and kept as saved.
  const opensWithHero = draft.sections[0]?.type === "hero";
  const clientErrors = validate(draft, isSystem, t);
  const err = (k: string) => serverErrors[k] ?? (showErrors ? clientErrors[k] : undefined);
  const sectionErrors = (i: number) =>
    Object.entries({ ...(showErrors ? clientErrors : {}), ...serverErrors }).filter(([k]) => k.startsWith(`blocks.${i}.`) || k === `blocks.${i}`);
  const dirty = JSON.stringify(draft) !== baseline || drafts.dirty;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (pageId && loadError) {
    return (
      <div className="rounded-md border border-line bg-card p-10 text-center">
        <p className="font-medium">{loadError.status === 404 ? t("Page not found") : t("Could not load the page")}</p>
        <p className="mt-1 text-[0.88rem] text-muted">{loadError.status === 404 ? t("It may have been deleted.") : loadError.message}</p>
        <Link href="/admin/pages" className="mt-4 inline-block text-[0.88rem] underline">{t("Back to pages")}</Link>
      </div>
    );
  }
  if (pageId && !adopted) return <div className="h-96 animate-pulse rounded-md bg-paper-2" aria-busy="true" />;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setMenu = (patch: Partial<MenuDraft>) => {
    setDraft((d) => ({ ...d, menu: { ...d.menu, ...patch } }));
    setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("menu"))));
  };
  const setSections = (fn: (sections: Section[]) => Section[]) => {
    setDraft((d) => ({ ...d, sections: fn(d.sections) }));
    // Positions may shift, so the server's per-section messages no longer line up.
    setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("blocks."))));
  };
  const updateSection = (key: string, patch: Partial<Section>) =>
    setSections((list) => list.map((b) => (b.key === key ? ({ ...b, ...patch } as Section) : b)));
  // The home page opening stays first: it can't move, and nothing moves above it.
  const moveSection = (from: number, to: number) =>
    setSections((list) => {
      const target = allowedMove(list, from, to);
      return target === null ? list : arrayMove(list, from, target);
    });
  const addSection = (type: SectionType, preset?: SectionPreset) => {
    setSections((list) => [...list, newSection(type, preset)]);
    setChooserOpen(false);
  };

  const setTitleKa = (titleKa: string) => setDraft((d) => ({ ...d, titleKa, slug: slugTouched ? d.slug : slugify(d.titleEn || titleKa) }));
  const setTitleEn = (titleEn: string) => setDraft((d) => ({ ...d, titleEn, slug: slugTouched ? d.slug : slugify(titleEn || d.titleKa) }));
  const setTitleRu = (titleRu: string) => setDraft((d) => ({ ...d, titleRu }));

  // Photo picking for whichever section asked.
  const pickedSection = picking ? draft.sections.find((b) => b.key === picking.key) : undefined;
  const pickerInitial: ApiImage[] = picking && pickedSection ? initialFor(pickedSection, picking) : [];
  const onPicked = (images: ApiImage[]) => {
    if (!picking || !pickedSection) return;
    const patch = applyPicked(pickedSection, picking, images);
    if (patch) updateSection(picking.key, patch);
  };

  // A loaded version replaces the content; address, publish state and menu stay as they are.
  const applyVersion = (loadedVersion: LoadedVersion) => {
    const { seo, ...fields } = applyLoaded(loadedVersion, fromBlock);
    setDraft((d) => ({ ...d, ...fields, seo: seoDraftFrom(seo) }));
    setNotice(loadedVersion.notice);
    setServerErrors({});
    setShowErrors(false);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setServerErrors({});
    const count = Object.keys(clientErrors).length;
    if (count) {
      toast({ tone: "error", title: t("Check the highlighted fields"), body: t(count === 1 ? "{count} field needs attention." : "{count} fields need attention.", { count }) });
      return;
    }
    setSaving(true);
    try {
      const body = toInput(draft);
      await drafts.save(body);
      const saved = isNew
        ? await api<AdminPage>("/api/admin/pages", { method: "POST", body })
        : await api<AdminPage>(`/api/admin/pages/${pageId}`, { method: "PUT", body });
      toast({ tone: "success", title: isNew ? t("Page created") : t("Changes saved"), body: saved.isPublished ? t("{titleKa} is live on the website.", { titleKa: saved.titleKa }) : t("{titleKa} is saved as a draft.", { titleKa: saved.titleKa }) });
      if (isNew) {
        // A new page opens in its own editor, so the admin can go on with it.
        router.replace(`/admin/pages/${saved.id}/edit`);
      } else {
        // Stay on the page: the form takes the saved version, so "unsaved changes" clears.
        replaceLoaded(() => saved);
        setSaving(false);
      }
    } catch (error) {
      setSaving(false);
      const { fields, message } = errorsFrom(error);
      setServerErrors(fields);
      if (draft.restoredFrom && error instanceof ApiError && error.code === "INVALID_REFERENCE") {
        toast({ tone: "error", title: t("Could not save"), body: t("A photo in this version was deleted meanwhile. Open History and load the version again.") });
        return;
      }
      toast({ tone: "error", title: t("Could not save"), body: Object.keys(fields).length ? t("Check the highlighted fields.") : message });
    }
  }

  async function remove() {
    try {
      await api(`/api/admin/pages/${pageId}`, { method: "DELETE" });
      toast({ tone: "success", title: t("Page deleted"), body: draft.titleKa });
      router.push("/admin/pages");
    } catch (error) {
      toast({ tone: "error", title: t("Could not delete"), body: error instanceof Error ? error.message : "" });
    }
  }

  const cancel = () => (dirty ? setConfirmLeave(true) : router.push("/admin/pages"));
  const publicPath = adopted ? publicPathOf({ ...adopted, slug: draft.slug }) : `/${draft.slug || "…"}`;
  const knownTop = new Set(["slug", "titleKa", "titleEn", "titleRu", "eyebrowKa", "eyebrowEn", "eyebrowRu", "headlineKa", "headlineEn", "headlineRu", "introKa", "introEn", "introRu"]);
  // Home: its opening section stays first (the server checks this too).
  const top = lockedTop(draft.sections);
  const generalErrors = Object.entries(serverErrors).filter(([k]) => !knownTop.has(k) && !k.startsWith("blocks.") && !k.startsWith("menu") && !k.startsWith("seo."));

  return (
    <Translations drafts={drafts}>
    <form onSubmit={submit} noValidate>
      <ReadOnlyFieldset>
      <PageHeader
        title={isNew ? t("New page") : t("Edit {value}", { value: adopted?.titleKa ?? "" })}
        description={t("Public address: {publicPath}{value}", { publicPath, value: draft.isPublished ? "" : t(" (draft: not shown on the website)") })}
        actions={
          <>
            {!isNew && <HistoryButton onClick={() => setHistoryOpen(true)} />}
            {!isNew && !isSystem && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="text-danger">
                <Trash2 aria-hidden className="size-4" />{" "}{t("Delete")}</Button>
            )}
            {!isNew && adopted?.isPublished && (
              // The saved address, not the one being typed: the page only exists there once saved.
              <a href={publicPathOf(adopted)} target="_blank" rel="noopener" className={buttonClass("ghost", "sm")}>
                <ExternalLink aria-hidden className="size-4" />{" "}{t("View on website")}<span className="sr-only">{" "}{t("(new tab)")}</span>
              </a>
            )}
            <Button type="button" variant="outline" size="sm" onClick={cancel}>
              {dirty || isNew ? t("Cancel") : t("Back to pages")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {isNew ? t("Create page") : t("Save changes")}
            </Button>
          </>
        }
      />

      {generalErrors.length > 0 && (
        <div role="alert" className="mb-6 bg-danger-soft px-4 py-3 text-[0.88rem] text-danger">
          {generalErrors.map(([k, v]) => (
            <p key={k}>
              {k}: {v}
            </p>
          ))}
        </div>
      )}

      <RestoreNoticeBox notice={notice} />

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel title={t("Page")} description={t("Georgian is the main language. English and Russian are optional; empty English fields show the Georgian text, empty Russian fields the English (or Georgian) text.")}>
            <BiField label={t("Title")} required maxLength={120} hint={opensWithHero ? t("The page's name in the menus and here. The texts visitors see at the top of the home page are in “Home opening” below.") : isSystem ? t("The page's name in the menus and here. The big heading on the page is the Headline below.") : undefined} ka={draft.titleKa} en={draft.titleEn} ru={draft.titleRu} onKa={setTitleKa} onEn={setTitleEn} onRu={setTitleRu} errorKa={err("titleKa")} errorEn={err("titleEn")} errorRu={err("titleRu")} />
            {!opensWithHero && (
              <>
                <BiField label={t("Small line above the heading")} maxLength={80} hint={t("Optional")} ka={draft.eyebrowKa} en={draft.eyebrowEn} ru={draft.eyebrowRu} onKa={(v) => set("eyebrowKa", v)} onEn={(v) => set("eyebrowEn", v)} onRu={(v) => set("eyebrowRu", v)} errorKa={err("eyebrowKa")} errorEn={err("eyebrowEn")} errorRu={err("eyebrowRu")} />
                <BiField label={t("Headline")} maxLength={200} hint={t("Optional. The big heading on the page; empty = the page title.")} ka={draft.headlineKa} en={draft.headlineEn} ru={draft.headlineRu} onKa={(v) => set("headlineKa", v)} onEn={(v) => set("headlineEn", v)} onRu={(v) => set("headlineRu", v)} errorKa={err("headlineKa")} errorEn={err("headlineEn")} errorRu={err("headlineRu")} />
              </>
            )}
            {!isSystem && (
              <div className="sm:col-span-2">
                <Field label={t("URL slug")} required error={err("slug")} hint={t("/{value} · Latin letters, numbers and hyphens", { value: draft.slug || "your-page" })}>
                  {(a) => (
                    <Input
                      {...a}
                      value={draft.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                      }}
                    />
                  )}
                </Field>
              </div>
            )}
            {!opensWithHero && <BiField label={t("Intro")} multiline rows={3} maxLength={400} hint={t("Short text under the title")} ka={draft.introKa} en={draft.introEn} ru={draft.introRu} onKa={(v) => set("introKa", v)} onEn={(v) => set("introEn", v)} onRu={(v) => set("introRu", v)} errorKa={err("introKa")} errorEn={err("introEn")} errorRu={err("introRu")} />}
          </Panel>

          <section aria-label={t("Page sections")} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[0.95rem] font-semibold">{t("Sections · {count}", { count: draft.sections.length })}</h2>
              <Button type="button" variant="outline" size="sm" onClick={() => setChooserOpen(true)}>
                <Plus aria-hidden className="size-4" />{" "}{t("Add section")}</Button>
            </div>
            {draft.sections.length === 0 && (
              <p className="rounded-md border border-dashed border-line-strong px-4 py-10 text-center text-[0.88rem] text-muted">{t("No sections yet. Use “Add section” to add text, photos, a banner, a gallery or cards.")}</p>
            )}
            <SortableList ids={draft.sections.map((b) => b.key)} onMove={moveSection}>
            {draft.sections.map((b, i) => {
              const fixed = i < top;
              const errors = sectionErrors(i);
              const shown = new Set<string>();
              const errorFor = (field: string) => {
                const key = `blocks.${i}.${field}`;
                const msg = serverErrors[key] ?? (showErrors ? clientErrors[key] : undefined);
                if (msg) shown.add(key);
                return msg;
              };
              const editor = sectionFields({ section: b, update: (patch) => updateSection(b.key, patch), pick: setPicking, errorFor, t });
              // Messages for fields the form doesn't show next to an input.
              const leftover = errors.filter(([k]) => !shown.has(k));
              return (
                <SortableItem key={b.key} id={b.key}>
                {(handle) => (
                <div className="rounded-md border border-line bg-card">
                  <div className="flex items-center justify-between border-b border-line px-2 py-2 sm:px-4">
                    <div className="flex items-center gap-1">
                      {!fixed && (
                        <button
                          type="button"
                          ref={handle.setActivatorNodeRef}
                          {...handle.attributes}
                          {...handle.listeners}
                          aria-label={t("Drag to reorder section {value} ({value2}). With the keyboard: Space to pick up, arrow keys to move, Space to drop.", { value: i + 1, value2: sectionName(b, t) })}
                          title={t("Drag to reorder")}
                          className="grid size-8 cursor-grab touch-none place-items-center text-muted hover:bg-paper-2 hover:text-ink active:cursor-grabbing"
                        >
                          <GripVertical aria-hidden className="size-4" />
                        </button>
                      )}
                      <p className="t-meta text-muted">
                        {i + 1} · {sectionName(b, t)}
                      </p>
                    </div>
                    {fixed ? (
                      <p className="text-[0.8rem] text-muted">{t(FIXED_SECTION_NOTE)}</p>
                    ) : (
                      <div className="flex items-center">
                        <IconButton label={t("Move section {value} up", { value: i + 1 })} icon={ArrowUp} disabled={i - 1 < top} onClick={() => moveSection(i, i - 1)} />
                        <IconButton label={t("Move section {value} down", { value: i + 1 })} icon={ArrowDown} disabled={i === draft.sections.length - 1} onClick={() => moveSection(i, i + 1)} />
                        <IconButton
                          label={t("Duplicate section {value}", { value: i + 1 })}
                          icon={Copy}
                          onClick={() => setSections((list) => list.flatMap((x) => (x.key === b.key ? [x, { ...structuredClone(x), key: newKey() }] : [x])))}
                        />
                        <IconButton label={t("Remove section {value}", { value: i + 1 })} icon={Trash2} tone="danger" onClick={() => setSections((list) => list.filter((x) => x.key !== b.key))} />
                      </div>
                    )}
                  </div>
                  <div className="grid gap-4 p-4 sm:grid-cols-2 [&>*]:min-w-0">
                    {editor}
                    <SectionStylePanel value={b.style} page={draft.style} onChange={(patch) => setSections((list) => list.map((x) => (x.key === b.key ? { ...x, style: { ...x.style, ...patch } } : x)))} />
                    <ElementStylesPanel
                      parts={sectionParts(b, t)}
                      value={b.style.elements}
                      onChange={(path, patch) => setSections((list) => list.map((x) => (x.key === b.key ? { ...x, style: { ...x.style, elements: patchElement(x.style.elements, path, patch) } } : x)))}
                    />
                    {leftover.length > 0 && (
                      <div role="alert" className="text-[0.8rem] text-danger sm:col-span-2">
                        {leftover.map(([k, v]) => (
                          <p key={k}>{v}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                )}
                </SortableItem>
              );
            })}
            </SortableList>
            {draft.sections.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setChooserOpen(true)}>
                <Plus aria-hidden className="size-4" />{" "}{t("Add section")}</Button>
            )}
          </section>

          <SeoPanel
            value={draft.seo}
            onChange={(patch) => {
              setDraft((d) => ({ ...d, seo: { ...d.seo, ...patch } }));
              setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("seo."))));
            }}
            error={err}
            fallbackTitle={draft.titleKa}
            fallbackDescription={draft.introKa}
            path={isSystem && adopted ? publicPathOf(adopted) : `/${draft.slug || "…"}`}
          />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto">
          <div className="rounded-md border border-line bg-card p-5">
            {isSystem ? (
              <p className="text-[0.85rem] text-muted">{t("Built-in page: always published, and its address can’t change.")}</p>
            ) : (
              <Toggle checked={draft.isPublished} onChange={(v) => set("isPublished", v)} label={t("Published")} description={t("Show this page on the website.")} />
            )}
          </div>

          <fieldset className="space-y-4 rounded-md border border-line bg-card p-5">
            <legend className="sr-only">{t("Menu")}</legend>
            <div>
              <h2 aria-hidden className="text-[0.95rem] font-semibold">{t("Menu")}</h2>
              <p className="mt-0.5 text-[0.8rem] text-muted">{t("Where this page appears in the site menus.")}{!draft.isPublished && !isSystem ? t(" Draft pages are never shown.") : ""}</p>
            </div>
            {(["header", "footer"] as const).map((where) => (
              <div key={where} className="space-y-2">
                <Toggle
                  checked={draft.menu[where].show}
                  onChange={(v) => setMenu({ [where]: { ...draft.menu[where], show: v } })}
                  label={where === "header" ? t("Show in top menu") : t("Show in footer menu")}
                  description={where === "footer" ? t("Kept for later: the current design's footer has no links.") : undefined}
                />
                {draft.menu[where].show && (
                  <Field label={t("Position")} error={err(`menu.${where}.position`) ?? err(`menu.${where}`)} hint={t("1 = first. Empty = keep its place, or add at the end.")}>
                    {(a) => (
                      <Input
                        {...a}
                        type="number"
                        min={1}
                        max={12}
                        inputMode="numeric"
                        className="w-24"
                        value={draft.menu[where].position}
                        onChange={(e) => setMenu({ [where]: { ...draft.menu[where], position: e.target.value } })}
                      />
                    )}
                  </Field>
                )}
                {!draft.menu[where].show && err(`menu.${where}`) && (
                  <p role="alert" className="text-[0.8rem] text-danger">
                    {err(`menu.${where}`)}
                  </p>
                )}
              </div>
            ))}
            <BiField
              label={t("Menu label")}
              hint={t("Optional, up to 40 characters. Empty = page title.")}
              whenEmpty={t("Empty = the page title")}
              maxLength={40}
              ka={draft.menu.labelKa}
              en={draft.menu.labelEn}
              ru={draft.menu.labelRu}
              onKa={(labelKa) => setMenu({ labelKa })}
              onEn={(labelEn) => setMenu({ labelEn })}
              onRu={(labelRu) => setMenu({ labelRu })}
              errorKa={err("menu.labelKa")}
              errorEn={err("menu.labelEn")}
              errorRu={err("menu.labelRu")}
              placeholders={{
                ka: draft.titleKa || t("Page title"),
                en: draft.titleEn || draft.titleKa || t("Page title"),
                ru: draft.titleRu || draft.titleEn || draft.titleKa || t("Page title"),
              }}
            />
          </fieldset>

          <PageColorsPanel value={draft.style} onChange={(patch) => setDraft((d) => ({ ...d, style: { ...d.style, ...patch } }))} />
          {/* Home opens with its own section, which holds the heading. */}
          {top === 0 && (
            <ElementStylesPanel
              parts={pageParts(t)}
              value={draft.style.elements}
              onChange={(path, patch) => setDraft((d) => ({ ...d, style: { ...d.style, elements: patchElement(d.style.elements, path, patch) } }))}
            />
          )}

          {dirty && <p className="text-[0.8rem] text-warn">{t("You have unsaved changes.")}</p>}
        </aside>
      </div>

      <Dialog
        open={chooserOpen}
        onClose={() => setChooserOpen(false)}
        title={t("Add a section")}
        description={t("Choose what to add at the end of the page. You can move it afterwards.")}
        size="lg"
      >
        <SectionChooserList onChoose={addSection} />
      </Dialog>

      <ImagePicker
        open={picking !== null}
        onClose={() => setPicking(null)}
        multiple={picking?.kind === "gallery"}
        initial={pickerInitial}
        onSelect={onPicked}
        title={picking?.kind === "gallery" ? t("Select photos") : t("Choose a photo")}
      />
      {pageId && <PageHistory pageId={pageId} open={historyOpen} onClose={() => setHistoryOpen(false)} dirty={dirty} onLoaded={applyVersion} />}
      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title={t("Discard unsaved changes?")}
        description={t("Your edits to this page will be lost.")}
        confirmLabel={t("Discard")}
        onConfirm={() => router.push("/admin/pages")}
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t("Delete \"{titleKa}\"?", { titleKa: adopted?.titleKa })}
        description={t("The page and its menu links will be removed from the website. This cannot be undone.")}
        confirmLabel={t("Delete page")}
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
      />
      </ReadOnlyFieldset>
    </form>
    </Translations>
  );
}

function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-md border border-line bg-card">
      <legend className="sr-only">{title}</legend>
      <div className="border-b border-line px-5 py-3.5">
        <h2 aria-hidden className="text-[0.95rem] font-semibold">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[0.82rem] text-muted">{description}</p>}
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-2 [&>*]:min-w-0">{children}</div>
    </fieldset>
  );
}
