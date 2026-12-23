"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, Copy, EyeOff, ExternalLink, GripVertical, History, ImagePlus, Palette, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { PageHistory, RestoreNoticeBox } from "@/components/admin/PageHistory";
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
import { BlockBody, KIND, blockAlign, containerClass } from "@/components/sections/PageBlocks";
import { PageIntro } from "@/components/sections/PageIntro";
import { buttonClass } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, ApiError, errorsFrom, type AdminPage, type ApiImage, type LoadedVersion, type PageInput, type RestoreNotice, type SeoFields } from "@/lib/api";
import { DISPLAY_ORDER, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { cx } from "@/lib/format";
import { applyLoaded, isEmptyNotice, loadedSaveFields } from "@/lib/page-history";
import { toPreviewBlock } from "@/lib/section-preview";
import { ALIGN_CLASS, CHROME_STYLE, PADDING_CLASS, SURFACE_CLASS, cleanPageStyle, pageColorStyle, sectionColorStyle, type PageStyle, type SectionStyle } from "@/lib/style";
import { languageName, Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { reworded, standIn, takeApart } from "@/lib/added-language";
import { AddedLanguageProvider, useAddedLanguage } from "./AddedLanguage";
import { InlineText } from "./InlineText";
import { LANG_NAME, RichField, makeTextEditing } from "./TextEditing";
import { useT } from "@/components/admin/i18n";
import { msg } from "@/i18n/admin";

type Lang = Locale;

/** The Georgian, English or Russian value, for the language being edited. */
const inLang = <T,>(lang: Lang, ka: T, en: T, ru: T): T => (lang === "ka" ? ka : lang === "en" ? en : ru);

type Draft = {
  kind: AdminPage["kind"];
  slug: string;
  titleKa: string;
  titleEn: string;
  titleRu: string;
  eyebrowKa: string;
  eyebrowEn: string;
  eyebrowRu: string;
  headlineKa: string;
  headlineEn: string;
  headlineRu: string;
  introKa: string;
  introEn: string;
  introRu: string;
  isPublished: boolean;
  sections: Section[];
  style: PageStyle;
  /** Search-engine fields: null (left as stored) until a version is loaded, then that version's. */
  seo: SeoFields | null;
  /** The loaded history entry this draft came from, if any. */
  restoredFrom: string | null;
};

function fromPage(p: AdminPage): Draft {
  return {
    kind: p.kind,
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
    seo: null,
    restoredFrom: null,
  };
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);

/**
 * The full save body. The menu is left out, so the page's menu entries stay as they are; the
 * search-engine fields and the restore source go only after a version was loaded.
 */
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
    ...loadedSaveFields(d),
  };
}

/** A copy of a section with fresh keys (cards keep their content but get new item keys). */
function duplicate(s: Section): Section {
  const copy = structuredClone(s) as Section;
  copy.key = newKey();
  if (copy.type === "cards") copy.items = copy.items.map((i) => ({ ...i, key: newKey("card") }));
  return copy;
}

type Panel = { kind: "section"; key: string } | { kind: "page" } | null;

/** Edit the page in place, in its real look. Saving keeps the editor open; `onClose(true)` when anything was saved. */
export function LiveEditor({ pageId, onClose }: { pageId: string; onClose: (saved: boolean) => void }) {
  const t = useT();
  const toast = useToast();
  const drafts = useTranslationDrafts();
  const { data: loaded, error: loadError } = useApiData<AdminPage>(`/api/admin/pages/${pageId}`);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [baseline, setBaseline] = useState("");
  const [adopted, setAdopted] = useState<AdminPage | undefined>(undefined);
  if (loaded && adopted !== loaded) {
    const d = fromPage(loaded);
    setAdopted(loaded);
    setDraft(d);
    setBaseline(JSON.stringify(d));
  }

  /** The language on the page: a built-in one, or the code of one added to the website. */
  const [shownLang, setShownLang] = useState<string>("ka");
  const language = drafts.languages.find((l) => l.code === shownLang);
  const added = useMemo(() => (language ? { code: language.code, name: languageName(language, t) } : null), [language, t]);
  // An added language is drawn from the page's stand-in, as its English (lib/added-language.ts).
  const lang: Lang = language ? "en" : (shownLang as Lang);
  const [panel, setPanel] = useState<Panel>(null);
  const [chooserAt, setChooserAt] = useState<number | null>(null);
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  // Saved at least once since opening: closing the editor then shows the page as saved.
  const [savedOnce, setSavedOnce] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  // What loading a version left out; shown until the next save or load.
  const [notice, setNotice] = useState<RestoreNotice | null>(null);
  // Counts loaded versions, so the page's own in-place texts show the loaded text (they re-read only on a new key).
  const [loads, setLoads] = useState(0);

  const dirty = draft !== null && (JSON.stringify(draft) !== baseline || drafts.dirty);

  // The page's translations, known before anything is reworded so that they can follow the text.
  const languageCount = drafts.languages.length;
  useEffect(() => {
    if (adopted && languageCount) drafts.loadAll(toInput(fromPage(adopted))).catch(() => {});
  }, [adopted, drafts, languageCount]);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Esc closes the side panel.
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  if (loadError) {
    return (
      <div style={CHROME_STYLE} className="shell py-40 text-center">
        <p className="font-medium">{t("Could not open the editor")}</p>
        <p className="mt-1 text-[0.9rem] text-muted">{loadError.message}</p>
        <button type="button" onClick={() => onClose(false)} className="mt-4 underline">{t("Back to the page")}</button>
      </div>
    );
  }
  if (!draft) {
    return (
      <div className="shell py-40 text-center text-muted" role="status">{t("Opening the editor…")}</div>
    );
  }

  /** Texts in an added language can't be kept without the text they translate: says so, and answers false. */
  const translate = (source: Parameters<typeof drafts.set>[1] | null, value: Parameters<typeof drafts.set>[2]) => {
    if (source !== null) drafts.set(shownLang, source, value);
    else toast({ tone: "info", title: t("Write the text in Georgian or English first") });
    return source !== null;
  };
  /**
   * What changed on the page itself, as a patch of the real page or section: in an added language the
   * texts go to its translations; in a built-in one, a reworded text keeps its translations.
   */
  const fromShown = <T extends object>(real: T, shown: T, patch: Partial<T>): { patch: Partial<T>; kept: boolean } => {
    let kept = true;
    if (!language) {
      for (const l of drafts.languages) reworded(real, { ...real, ...patch }, l.baseLocale, (from, to) => drafts.rename(l.code, from, to));
      return { patch, kept };
    }
    const next = takeApart({ ...shown, ...patch }, shown, real, (source, value) => {
      if (!translate(source, value)) kept = false;
    });
    return { patch: Object.fromEntries(Object.keys(patch).map((k) => [k, next[k as keyof T]])) as Partial<T>, kept };
  };
  const shown = language ? standIn(draft, language.baseLocale, (source) => drafts.get(language.code, source)) : draft;
  /** A text of the page's opening, edited in place. */
  const set = (patch: Partial<Draft>) => {
    const change = fromShown(draft, shown, patch);
    setDraft((d) => (d ? { ...d, ...change.patch } : d));
    return change.kept;
  };
  /** A section edited in place. */
  const updateShown = (index: number, patch: Partial<Section>) => {
    const real = draft.sections[index]!;
    const change = fromShown<Section>(real, shown.sections[index]!, patch);
    update(real.key, change.patch);
    return change.kept;
  };
  const showLanguage = async (code: string) => {
    // Its translations first, so no text shows as missing for a moment.
    if (drafts.languages.some((l) => l.code === code)) {
      try {
        await drafts.loadAll(toInput(draft));
      } catch (error) {
        toast({ tone: "error", title: t("Couldn't load the translations"), body: errorsFrom(error).message });
        return;
      }
    }
    setShownLang(code);
  };
  const setSections = (fn: (list: Section[]) => Section[]) => {
    setDraft((d) => (d ? { ...d, sections: fn(d.sections) } : d));
    setErrors({});
  };
  const update = (key: string, patch: Partial<Section>) => setDraft((d) => (d ? { ...d, sections: d.sections.map((s) => (s.key === key ? ({ ...s, ...patch } as Section) : s)) } : d));
  const updateStyle = (key: string, patch: Partial<SectionStyle>) =>
    setDraft((d) => (d ? { ...d, sections: d.sections.map((s) => (s.key === key ? { ...s, style: { ...s.style, ...patch } } : s)) } : d));
  // The home page opening stays first: it can't move, and nothing moves above it.
  const move = (from: number, to: number) =>
    setSections((list) => {
      const target = allowedMove(list, from, to);
      return target === null ? list : arrayMove(list, from, target);
    });

  const insert = (type: SectionType, at: number, preset?: SectionPreset) => {
    const section = newSection(type, preset);
    setSections((list) => {
      const where = Math.max(at, lockedTop(list));
      return [...list.slice(0, where), section, ...list.slice(where)];
    });
    setChooserAt(null);
    // Sections that need a photo open the picker straight away.
    if (type === "image" || type === "banner" || type === "textImage") setPicking({ key: section.key, kind: "image" });
    if (type === "gallery") setPicking({ key: section.key, kind: "gallery" });
  };

  // Photo picking for whichever section asked.
  const picked = picking ? draft.sections.find((s) => s.key === picking.key) : undefined;
  const pickerInitial: ApiImage[] = picking && picked ? initialFor(picked, picking) : [];
  const onPicked = (images: ApiImage[]) => {
    if (!picking || !picked) return;
    const patch = applyPicked(picked, picking, images);
    if (patch) update(picking.key, patch);
  };

  // A loaded version replaces the content and SEO; address, publish state and menu stay as they are.
  const applyVersion = (loadedVersion: LoadedVersion) => {
    const fields = applyLoaded(loadedVersion, fromBlock);
    drafts.loadAll(toInput({ ...draft, ...fields })).catch(() => {});
    setDraft((d) => (d ? { ...d, ...fields } : d));
    setNotice(loadedVersion.notice);
    setLoads((n) => n + 1);
    setErrors({});
    setPanel(null);
  };

  async function save() {
    if (!draft) return;
    const problems: Record<string, string> = {};
    if (!draft.titleKa.trim()) problems.titleKa = t("The Georgian page title is required.");
    draft.sections.forEach((s, i) => validateSection(s, i, problems, t));
    if (Object.keys(problems).length) {
      setErrors(problems);
      toast({ tone: "error", title: t("Not saved yet"), body: t(Object.keys(problems).length === 1 ? "{count} thing needs attention (marked in red)." : "{count} things need attention (marked in red).", { count: Object.keys(problems).length }) });
      return;
    }
    setSaving(true);
    try {
      const body = toInput(draft);
      await drafts.save(body);
      await api<AdminPage>(`/api/admin/pages/${pageId}`, { method: "PUT", body });
      // Stay in the editor. The saved draft is the new starting point; a version loaded from
      // History is now simply the saved page. Edits made while saving stay unsaved.
      const saved = { ...draft, restoredFrom: null };
      setBaseline(JSON.stringify(saved));
      setDraft((d) => (d ? { ...d, restoredFrom: null } : d));
      setSavedOnce(true);
      setSaving(false);
      toast({ tone: "success", title: t("Page saved"), body: draft.isPublished || draft.kind === "system" ? t("The changes are live.") : t("Saved as a draft.") });
    } catch (error) {
      setSaving(false);
      const { fields, message } = errorsFrom(error);
      setErrors(fields);
      if (draft.restoredFrom && error instanceof ApiError && error.code === "INVALID_REFERENCE") {
        toast({ tone: "error", title: t("Could not save"), body: t("A photo in this version was deleted meanwhile. Open History and load the version again.") });
        return;
      }
      toast({ tone: "error", title: t("Could not save"), body: Object.keys(fields).length ? t("Some content needs attention (marked in red).") : message });
    }
  }

  const cancel = () => (dirty ? setConfirmCancel(true) : onClose(savedOnce));
  const panelSection = panel?.kind === "section" ? draft.sections.find((s) => s.key === panel.key) : undefined;
  const panelIndex = panelSection ? draft.sections.indexOf(panelSection) : -1;
  const colors = pageColorStyle(draft.style);
  const errorCount = Object.keys(errors).length;
  const sectionErrors = (i: number) => Object.entries(errors).filter(([k]) => k.startsWith(`blocks.${i}.`) || k === `blocks.${i}`).map(([, v]) => v);

  const byLang = (ka: string, en: string, ru: string) => inLang(lang, ka, en, ru);
  const who = added?.name ?? t(LANG_NAME[lang]);
  const langProps = { lang, resetKey: `${shownLang}-${loads}` };
  // Built-in pages, and pages given their own heading, show the headline (not the title) and the
  // small line above it; decided once from the saved page, so clearing the field doesn't switch modes.
  const editsHeadline = draft.kind === "system" || !!(adopted && [adopted.headlineKa, adopted.headlineEn, adopted.headlineRu].some((v) => v?.trim()));
  const titleIn = (fallback: string) => byLang(shown.titleKa || fallback, shown.titleEn || shown.titleKa || fallback, shown.titleRu || shown.titleEn || shown.titleKa || fallback);
  const eyebrowHint = msg("Small line above the heading (optional)");
  // Home: the opening section holds the page heading, so the website shows no page intro (BuiltInPage).
  const top = lockedTop(draft.sections);

  return (
    <Translations drafts={drafts}>
      <AddedLanguageProvider value={added}>
      <div style={colors} className={cx("pb-28", colors && "page-has-colors")}>
        {top === 0 && (
          <PageIntro
            eyebrow={
              editsHeadline ? (
                <InlineText
                  value={byLang(shown.eyebrowKa, shown.eyebrowEn, shown.eyebrowRu)}
                  placeholder={byLang(t(eyebrowHint), shown.eyebrowKa || t(eyebrowHint), shown.eyebrowEn || shown.eyebrowKa || t(eyebrowHint))}
                  label={t("Small line above the heading ({value})", { value: who })}
                  maxLength={80}
                  onChange={(v) => set(lang === "ka" ? { eyebrowKa: v } : lang === "en" ? { eyebrowEn: v } : { eyebrowRu: v })}
                  {...langProps}
                />
              ) : (
                "MANI DEVELOPMENT"
              )
            }
            title={
              editsHeadline ? (
                <InlineText
                  value={byLang(shown.headlineKa, shown.headlineEn, shown.headlineRu)}
                  placeholder={byLang(titleIn(t("Page heading")), shown.headlineKa || titleIn(t("Page heading")), shown.headlineEn || shown.headlineKa || titleIn(t("Page heading")))}
                  label={t("Page heading ({value}). Empty = the page title.", { value: who })}
                  maxLength={200}
                  onChange={(v) => set(lang === "ka" ? { headlineKa: v } : lang === "en" ? { headlineEn: v } : { headlineRu: v })}
                  {...langProps}
                />
              ) : (
                <InlineText
                  value={byLang(shown.titleKa, shown.titleEn, shown.titleRu)}
                  placeholder={byLang(t("Page title"), shown.titleKa || t("Page title"), shown.titleEn || shown.titleKa || t("Page title"))}
                  label={t("Page title ({value})", { value: who })}
                  maxLength={120}
                  onChange={(v) => set(lang === "ka" ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
                  {...langProps}
                />
              )
            }
            lead={
              <InlineText
                value={byLang(shown.introKa, shown.introEn, shown.introRu)}
                placeholder={byLang(t("Short intro (optional)"), shown.introKa || t("Short intro (optional)"), shown.introEn || shown.introKa || t("Short intro (optional)"))}
                label={t("Page intro ({value})", { value: who })}
                maxLength={400}
                multiline
                onChange={(v) => set(lang === "ka" ? { introKa: v } : lang === "en" ? { introEn: v } : { introRu: v })}
                {...langProps}
              />
            }
          />
        )}
        {!isEmptyNotice(notice) && (
          <div style={CHROME_STYLE}>
            <RestoreNoticeBox notice={notice} className="shell mb-4 border border-warn/40 bg-card px-4 py-3 text-[0.85rem]" />
          </div>
        )}
        {errors.titleKa && (
          <p role="alert" style={CHROME_STYLE} className="shell mb-4 bg-danger-soft px-3 py-2 text-[0.85rem] text-danger">
            {errors.titleKa}
          </p>
        )}

        <article>
          {top === 0 && <Inserter onClick={() => setChooserAt(0)} label={t("Add a section at the top")} />}
          <SortableList ids={draft.sections.map((s) => s.key)} onMove={move}>
            {draft.sections.map((s, i) => (
              <SortableItem key={s.key} id={s.key}>
                {(handle) => (
                  <>
                    <LiveSection
                      section={shown.sections[i]!}
                      index={i}
                      count={draft.sections.length}
                      top={top}
                      lang={lang}
                      dragHandle={
                        i < top ? null : (
                          <button
                            type="button"
                            ref={handle.setActivatorNodeRef}
                            {...handle.attributes}
                            {...handle.listeners}
                            aria-label={t("Drag to move section {value} ({value2}). Keyboard: Space to pick up, arrow keys to move, Space to drop.", { value: i + 1, value2: sectionName(s, t) })}
                            title={t("Drag to move")}
                            className="grid size-8 cursor-grab touch-none place-items-center text-muted hover:bg-paper-2 active:cursor-grabbing"
                          >
                            <GripVertical aria-hidden className="size-4" />
                          </button>
                        )
                      }
                      selected={panel?.kind === "section" && panel.key === s.key}
                      problems={sectionErrors(i)}
                      update={(patch) => updateShown(i, patch)}
                      pick={setPicking}
                      onMove={(dir) => move(i, i + dir)}
                      onStyle={() => setPanel({ kind: "section", key: s.key })}
                      onDuplicate={() => setSections((list) => [...list.slice(0, i + 1), duplicate(s), ...list.slice(i + 1)])}
                      onDelete={() => setToDelete(s.key)}
                    />
                    <Inserter onClick={() => setChooserAt(i + 1)} label={t("Add a section after section {value}", { value: i + 1 })} />
                  </>
                )}
              </SortableItem>
            ))}
          </SortableList>
          {draft.sections.length === 0 && (
            <p style={CHROME_STYLE} className="shell rounded-md border border-dashed border-line-strong py-12 text-center text-muted">{t("No sections yet. Use the + button to add one.")}</p>
          )}
        </article>
      </div>
      </AddedLanguageProvider>

      {/* Editing bar */}
      <div style={CHROME_STYLE} role="toolbar" aria-label={t("Page editing")} className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[88rem] flex-wrap items-center gap-2 px-4 py-2.5">
          <p className="mr-1 text-[0.85rem] font-semibold">{t("Editing page")}</p>
          <div role="group" aria-label={t("Language being edited")} className="inline-flex rounded-full bg-paper-2 p-1">
            {[...DISPLAY_ORDER.map((l) => ({ code: l as string, name: LOCALE_LABELS[l].native })), ...drafts.languages.map((l) => ({ code: l.code, name: l.nativeName }))].map((l) => (
              <button
                key={l.code}
                type="button"
                lang={l.code}
                aria-pressed={shownLang === l.code}
                onClick={() => void showLanguage(l.code)}
                className={cx("h-8 rounded-full px-3 text-[0.8rem]", shownLang === l.code ? "bg-ink text-paper" : "text-muted hover:text-ink")}
              >
                {l.name}
              </button>
            ))}
          </div>
          <BarButton onClick={() => setPanel({ kind: "page" })} icon={Palette} pressed={panel?.kind === "page"}>{t("Page colors")}</BarButton>
          <BarButton onClick={() => setHistoryOpen(true)} icon={History} pressed={historyOpen}>{t("History")}</BarButton>
          <span className="flex-1" />
          {dirty ? (
            <span className="inline-flex items-center gap-1.5 text-[0.8rem] text-warn" role="status">
              <span aria-hidden className="size-2 rounded-full bg-warn" />{" "}{t("Unsaved changes")}</span>
          ) : (
            <span className="text-[0.8rem] text-muted" role="status">{t("No changes")}</span>
          )}
          {errorCount > 0 && (
            <span className="text-[0.8rem] text-danger" role="alert">
              {t(errorCount === 1 ? "{count} problem" : "{count} problems", { count: errorCount })}
            </span>
          )}
          <a href={`/admin/pages/${pageId}/edit`} className="inline-flex h-9 items-center gap-1.5 px-3 text-[0.82rem] text-muted hover:bg-paper-2 hover:text-ink">
            <ExternalLink aria-hidden className="size-4" />{" "}{t("Open in admin editor")}</a>
          <button type="button" onClick={cancel} className="h-9 border border-line-strong px-4 text-[0.85rem] hover:border-ink">
            {dirty ? t("Cancel") : t("Close editor")}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !dirty}
            className="h-9 bg-ink px-5 text-[0.85rem] font-medium text-paper hover:bg-accent disabled:opacity-50"
          >
            {saving ? t("Saving…") : t("Save")}
          </button>
        </div>
      </div>

      {/* Side panel: one section's settings, or the page colors */}
      {panel && (
        <aside
          style={CHROME_STYLE}
          aria-label={panel.kind === "page" ? t("Page colors") : t("Section settings")}
          className="fixed top-[var(--header-h)] right-0 bottom-[3.75rem] z-[60] flex w-[min(24rem,100vw)] flex-col border-l border-line bg-card shadow-card"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[0.95rem] font-semibold">
              {panel.kind === "page" ? t("Page colors") : panelSection ? t("Section {value} · {value2}", { value: panelIndex + 1, value2: sectionName(panelSection, t) }) : t("Section")}
            </h2>
            <button type="button" onClick={() => setPanel(null)} aria-label={t("Close panel (Esc)")} className="grid size-9 place-items-center hover:bg-paper-2">
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {panel.kind === "page" && <PageColorsPanel value={draft.style} onChange={(patch) => setDraft((d) => (d ? { ...d, style: { ...d.style, ...patch } } : d))} />}
            {panelSection && (
              <>
                <SectionSettings section={panelSection} update={(patch) => update(panelSection.key, patch)} pick={setPicking} errorFor={(field) => errors[`blocks.${panelIndex}.${field}`]} />
                <SectionStylePanel bare value={panelSection.style} page={draft.style} onChange={(patch) => updateStyle(panelSection.key, patch)} />
              </>
            )}
          </div>
        </aside>
      )}

      {/* Dialogs use the editing palette, not the page's colors */}
      <div style={CHROME_STYLE}>
        <Dialog open={chooserAt !== null} onClose={() => setChooserAt(null)} title={t("Add a section")} description={t("Choose what to add here.")} size="lg">
          <SectionChooserList onChoose={(type, preset) => chooserAt !== null && insert(type, chooserAt, preset)} />
        </Dialog>
        <ImagePicker
          open={picking !== null}
          onClose={() => setPicking(null)}
          multiple={picking?.kind === "gallery"}
          initial={pickerInitial}
          onSelect={onPicked}
          title={picking?.kind === "gallery" ? t("Select photos") : t("Choose a photo")}
        />
        <ConfirmDialog
          open={toDelete !== null}
          onClose={() => setToDelete(null)}
          title={t("Delete this section?")}
          description={t("It disappears from the page when you save. Until then, Cancel brings it back.")}
          confirmLabel={t("Delete section")}
          onConfirm={() => {
            const key = toDelete;
            setToDelete(null);
            if (panel?.kind === "section" && panel.key === key) setPanel(null);
            setSections((list) => list.filter((s) => s.key !== key));
          }}
        />
        <PageHistory pageId={pageId} open={historyOpen} onClose={() => setHistoryOpen(false)} dirty={dirty} onLoaded={applyVersion} />
        <ConfirmDialog
          open={confirmCancel}
          onClose={() => setConfirmCancel(false)}
          title={t("Discard your changes?")}
          description={t("Everything you changed since opening the editor will be lost.")}
          confirmLabel={t("Discard changes")}
          onConfirm={() => {
            setConfirmCancel(false);
            onClose(savedOnce);
          }}
        />
      </div>
    </Translations>
  );
}

function BarButton({ onClick, icon: Icon, pressed, children }: { onClick: () => void; icon: typeof Palette; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cx("inline-flex h-9 items-center gap-1.5 px-3 text-[0.82rem]", pressed ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2")}
    >
      <Icon aria-hidden className="size-4" /> {children}
    </button>
  );
}

/** The "+" between sections. */
function Inserter({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <div style={CHROME_STYLE} className="group/ins relative flex h-6 items-center justify-center">
      <span aria-hidden className="absolute inset-x-[var(--gutter)] top-1/2 h-px bg-accent/40 opacity-0 transition-opacity group-focus-within/ins:opacity-100 group-hover/ins:opacity-100" />
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className="relative grid size-7 place-items-center rounded-full border border-line-strong bg-card text-ink-soft opacity-40 shadow-sm transition-opacity group-hover/ins:opacity-100 hover:border-ink focus-visible:opacity-100"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/**
 * Settings that aren't text on the page: heading size, button link, photo side, gallery photos.
 * The newer section types are edited here in full, with the same form as the admin page form.
 */
function SectionSettings({ section, update, pick, errorFor }: { section: Section; update: (patch: Partial<Section>) => void; pick: (t: PickTarget) => void; errorFor: (field: string) => string | undefined }) {
  const t = useT();
  switch (section.type) {
    case "heading":
      return (
        <Field label={t("Heading size")}>
          {(a) => (
            <Select {...a} value={section.level} onChange={(e) => update({ level: Number(e.target.value) as 2 | 3 })}>
              <option value={2}>{t("Section heading (H2)")}</option>
              <option value={3}>{t("Sub-heading (H3)")}</option>
            </Select>
          )}
        </Field>
      );
    case "banner":
      return (
        <Field label={t("Button link")} hint={t("A site page like /contact, or https://… The button label is edited on the page. Leave both empty for no button.")}>
          {(a) => <Input {...a} value={section.buttonHref} placeholder={t("/contact")} onChange={(e) => update({ buttonHref: e.target.value })} />}
        </Field>
      );
    case "textImage":
      return (
        <Field label={t("Photo side")}>
          {(a) => (
            <Select {...a} value={section.imageSide} onChange={(e) => update({ imageSide: e.target.value as "left" | "right" })}>
              <option value="right">{t("Photo on the right")}</option>
              <option value="left">{t("Photo on the left")}</option>
            </Select>
          )}
        </Field>
      );
    case "gallery":
      return (
        <button type="button" onClick={() => pick({ key: section.key, kind: "gallery" })} className="inline-flex h-9 items-center gap-1.5 border border-line-strong px-3 text-[0.85rem] hover:border-ink">
          <ImagePlus aria-hidden className="size-4" />{" "}{t("Choose photos ({count})", { count: section.images.length })}</button>
      );
    case "button":
    case "list":
    case "quote":
    case "divider":
    case "video":
    case "embed":
    case "columns":
    case "feature":
    case "points":
    case "stats":
    case "steps":
    case "faq":
    case "team":
    case "servicesList":
    case "hero":
    case "slider":
    case "servicesOverview":
    case "featuredProjects":
    case "testimonials":
    case "reviews":
    case "projectsExplorer":
    case "contact":
      // The side panel is narrow: every field (and each language) gets its own row.
      return <div className="grid gap-4 [&_.grid]:grid-cols-1!">{sectionFields({ section, update, pick, errorFor, t })}</div>;
    default:
      return null;
  }
}

type LiveSectionProps = {
  section: Section;
  index: number;
  count: number;
  /** How many sections at the top are fixed (the home page opening): 0 or 1. */
  top: number;
  lang: Lang;
  /** The drag handle button (built where the sortable item's handle is available). */
  dragHandle: ReactNode;
  selected: boolean;
  problems: string[];
  /** `false`: a text that can't be kept (in an added language, with nothing to translate). */
  update: (patch: Partial<Section>) => unknown;
  pick: (t: PickTarget) => void;
  onMove: (dir: -1 | 1) => void;
  onStyle: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

/** One section, in its real look, with text editable in place and a small tool bar on hover/focus. */
function LiveSection(props: LiveSectionProps) {
  const t = useT();
  const { section: s, index, count, top, dragHandle, selected, problems } = props;
  const label = `${index + 1} · ${sectionName(s, t)}`;
  const fixed = index < top;
  return (
    <section
      style={sectionColorStyle(s.style)}
      className={cx(
        "group/sec relative",
        SURFACE_CLASS[s.style.surface],
        s.style.hidden && "opacity-50",
        PADDING_CLASS[s.style.padding],
        ALIGN_CLASS[s.style.align],
        "outline-2 -outline-offset-2 outline-focus/60 hover:outline-dashed focus-within:outline-dashed",
        selected && "outline-solid!",
        problems.length > 0 && "outline-solid! outline-danger!",
      )}
    >
      {/* Section tools */}
      <div
        style={CHROME_STYLE}
        role="toolbar"
        aria-label={t("Section {label}", { label })}
        className={cx(
          "absolute top-2 left-2 z-20 flex items-center gap-0.5 rounded-md border border-line bg-card p-0.5 text-left shadow-card transition-opacity",
          // Keyboard focus scrolls the tools into view below the fixed site header.
          "[&>*]:scroll-mt-[calc(var(--header-h)+1rem)]",
          selected || problems.length ? "opacity-100" : "opacity-0 group-hover/sec:opacity-100 focus-within:opacity-100",
        )}
      >
        {dragHandle}
        <span className="px-1.5 text-[0.75rem] text-muted">{label}</span>
        {s.style.hidden && (
          <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 px-2 py-0.5 text-[0.72rem] text-ink-soft">
            <EyeOff aria-hidden className="size-3" />{" "}{t("Hidden from visitors")}</span>
        )}
        <Tool label={t("Move section {value} up", { value: index + 1 })} icon={ArrowUp} disabled={fixed || index - 1 < top} onClick={() => props.onMove(-1)} />
        <Tool label={t("Move section {value} down", { value: index + 1 })} icon={ArrowDown} disabled={fixed || index === count - 1} onClick={() => props.onMove(1)} />
        <Tool label={t("Style and settings for section {value}", { value: index + 1 })} icon={SlidersHorizontal} onClick={props.onStyle} pressed={selected} />
        {fixed ? (
          <span className="px-1.5 text-[0.72rem] text-muted">{t(FIXED_SECTION_NOTE)}</span>
        ) : (
          <>
            <Tool label={t("Duplicate section {value}", { value: index + 1 })} icon={Copy} onClick={props.onDuplicate} />
            <Tool label={t("Delete section {value}", { value: index + 1 })} icon={Trash2} danger onClick={props.onDelete} />
          </>
        )}
      </div>
      {problems.length > 0 && (
        <div style={CHROME_STYLE} role="alert" className="shell mt-10 mb-3 bg-danger-soft px-3 py-2 text-left text-[0.85rem] text-danger">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      <div className={containerClass(s.style.width, KIND[s.type])}>
        <SectionContent {...props} />
      </div>
    </section>
  );
}

function Tool({ label, icon: Icon, onClick, disabled, danger, pressed }: { label: string; icon: typeof X; onClick: () => void; disabled?: boolean; danger?: boolean; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cx(
        "grid size-8 place-items-center disabled:opacity-30",
        pressed ? "bg-ink text-paper" : danger ? "text-danger hover:bg-danger-soft" : "text-ink-soft hover:bg-paper-2",
      )}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}

/** "Change photo" over a photo. */
function PhotoButton({ onClick, label, hasPhoto }: { onClick: () => void; label: string; hasPhoto: boolean }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      style={CHROME_STYLE}
      aria-label={label}
      className="absolute right-3 bottom-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-card/95 px-3 text-[0.8rem] shadow-card hover:bg-card"
    >
      <ImagePlus aria-hidden className="size-4" /> {hasPhoto ? t("Change photo") : t("Add photo")}
    </button>
  );
}

function SectionContent({ section: s, lang, update, pick, onStyle }: LiveSectionProps) {
  const t = useT();
  const ka = lang === "ka";
  const added = useAddedLanguage();
  const who = added?.name ?? t(LANG_NAME[lang]);
  const code = added?.code ?? lang;
  // For English, an empty field shows the Georgian text as a hint (that's what visitors would see);
  // for Russian, the English text (or the Georgian one).
  const ph = (kaValue: string, enValue: string, fallback: string) => inLang(lang, fallback, kaValue || fallback, enValue || kaValue || fallback);
  const common = { lang, resetKey: `${s.key}-${code}` };
  const align = blockAlign(s.style.align);

  switch (s.type) {
    case "heading": {
      const Tag = s.level === 2 ? "h2" : "h3";
      return (
        <InlineText
          as={Tag}
          className={s.level === 2 ? "t-h2" : "t-h3"}
          value={inLang(lang, s.textKa, s.textEn, s.textRu)}
          placeholder={ph(s.textKa, s.textEn, t("Heading"))}
          label={t("Heading ({who})", { who })}
          maxLength={150}
          onChange={(v) => update(ka ? { textKa: v } : lang === "en" ? { textEn: v } : { textRu: v })}
          {...common}
        />
      );
    }
    case "text":
      return (
        <RichField
          key={`${s.key}-${code}`}
          lang={lang}
          value={inLang(lang, s.docKa, s.docEn, s.docRu)}
          kaEmpty={!s.docKa}
          onChange={(d) => update(ka ? { docKa: d } : lang === "en" ? { docEn: d } : { docRu: d })}
          className="space-y-4 text-[1.05rem] leading-[1.75] text-ink-soft"
        />
      );
    case "image":
      return (
        <figure>
          <div className="relative overflow-hidden rounded-[12px] bg-paper-2" style={{ aspectRatio: s.image ? `${s.image.width} / ${s.image.height}` : "16 / 9" }}>
            {s.image && <Img src={s.image.src} alt={s.image.alt} sizes="(min-width: 768px) 48rem, 100vw" />}
            <PhotoButton hasPhoto={!!s.image} label={t("Choose the photo for this section")} onClick={() => pick({ key: s.key, kind: "image" })} />
          </div>
          <InlineText
            as="figcaption"
            className="mt-2 block text-[0.85rem] text-muted"
            value={inLang(lang, s.captionKa, s.captionEn, s.captionRu)}
            placeholder={ph(s.captionKa, s.captionEn, t("Caption (optional)"))}
            label={t("Photo caption ({who})", { who })}
            maxLength={200}
            onChange={(v) => update(ka ? { captionKa: v } : lang === "en" ? { captionEn: v } : { captionRu: v })}
            {...common}
          />
        </figure>
      );
    case "banner":
      return (
        <div className="relative isolate flex min-h-[clamp(22rem,50vw,34rem)] flex-col justify-end overflow-hidden bg-night text-white">
          {s.image && <Img src={s.image.src} alt="" sizes="100vw" className="-z-10" />}
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
          <PhotoButton hasPhoto={!!s.image} label={t("Choose the banner photo")} onClick={() => pick({ key: s.key, kind: "image" })} />
          <div className="shell py-[clamp(2rem,6vw,4rem)]">
            <InlineText
              as="h2"
              className={cx("t-h2 block max-w-[18ch] text-white", align)}
              value={inLang(lang, s.titleKa, s.titleEn, s.titleRu)}
              placeholder={ph(s.titleKa, s.titleEn, t("Banner title"))}
              label={t("Banner title ({who})", { who })}
              maxLength={120}
              onChange={(v) => update(ka ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
              {...common}
            />
            <InlineText
              as="p"
              className={cx("t-lead mt-4 block max-w-2xl text-white/85", align)}
              value={inLang(lang, s.textKa, s.textEn, s.textRu)}
              placeholder={ph(s.textKa, s.textEn, t("Short text (optional)"))}
              label={t("Banner text ({who})", { who })}
              maxLength={300}
              multiline
              onChange={(v) => update(ka ? { textKa: v } : lang === "en" ? { textEn: v } : { textRu: v })}
              {...common}
            />
            {/* The website's light button (gold on the website's skin); the label is edited here, the link in the settings. */}
            <span className={buttonClass("light", "lg", "mt-8")}>
              <InlineText
                value={inLang(lang, s.buttonLabelKa, s.buttonLabelEn, s.buttonLabelRu)}
                placeholder={ph(s.buttonLabelKa, s.buttonLabelEn, t("Button label (optional)"))}
                label={t("Button label ({who}). The link is set in the section settings.", { who })}
                maxLength={40}
                onChange={(v) => update(ka ? { buttonLabelKa: v } : lang === "en" ? { buttonLabelEn: v } : { buttonLabelRu: v })}
                {...common}
              />
            </span>
          </div>
        </div>
      );
    case "gallery":
      return (
        <div>
          {s.images.length ? (
            <ul className="grid grid-cols-2 gap-[clamp(0.5rem,1.2vw,1rem)] md:grid-cols-4">
              {s.images.map((img) => (
                <li key={img.id} className="relative aspect-[4/3] overflow-hidden rounded-[6px]">
                  <Img src={img.src} alt={img.alt} sizes="25vw" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="border border-dashed border-line-strong py-10 text-center text-muted">{t("No photos yet (choose 2 to 30).")}</p>
          )}
          <button
            type="button"
            style={CHROME_STYLE}
            onClick={() => pick({ key: s.key, kind: "gallery" })}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3 text-[0.8rem] shadow-card"
          >
            <ImagePlus aria-hidden className="size-4" />{" "}{t("Choose photos ({count})", { count: s.images.length })}</button>
        </div>
      );
    case "textImage":
      return (
        <div className="grid items-center gap-[clamp(1.5rem,4vw,4rem)] lg:grid-cols-12">
          <div className={cx("relative aspect-[4/3] overflow-hidden rounded-[12px] bg-paper-2 lg:col-span-6", s.imageSide === "left" ? "lg:order-1" : "lg:order-2")}>
            {s.image && <Img src={s.image.src} alt={s.image.alt} sizes="(min-width: 1024px) 48vw, 100vw" />}
            <PhotoButton hasPhoto={!!s.image} label={t("Choose the photo for this section")} onClick={() => pick({ key: s.key, kind: "image" })} />
          </div>
          <div className={cx("lg:col-span-6", s.imageSide === "left" ? "lg:order-2 lg:pl-4" : "lg:order-1 lg:pr-4")}>
            <InlineText
              as="h2"
              className="t-h2 block"
              value={inLang(lang, s.titleKa, s.titleEn, s.titleRu)}
              placeholder={ph(s.titleKa, s.titleEn, t("Title (optional)"))}
              label={t("Title ({who})", { who })}
              maxLength={120}
              onChange={(v) => update(ka ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
              {...common}
            />
            <div className="mt-6">
              <RichField
                key={`${s.key}-${code}`}
                lang={lang}
                value={inLang(lang, s.docKa, s.docEn, s.docRu)}
                kaEmpty={!s.docKa}
                onChange={(d) => update(ka ? { docKa: d } : lang === "en" ? { docEn: d } : { docRu: d })}
                className="space-y-4 leading-[1.75] text-ink-soft"
              />
            </div>
          </div>
        </div>
      );
    case "cards": {
      const setItem = (key: string, patch: Partial<(typeof s.items)[number]>) => update({ items: s.items.map((c) => (c.key === key ? { ...c, ...patch } : c)) });
      return (
        <>
          <InlineText
            as="h2"
            className={cx("t-h2 block max-w-[20ch]", align)}
            value={inLang(lang, s.titleKa, s.titleEn, s.titleRu)}
            placeholder={ph(s.titleKa, s.titleEn, t("Section title (optional)"))}
            label={t("Cards section title ({who})", { who })}
            maxLength={120}
            onChange={(v) => update(ka ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
            {...common}
          />
          {/* As the website draws them: dark glass cards, paired when there are two or four, otherwise
              rows of three. A card's photo slot shows while it has none, so one can be added. */}
          <ul className={cx("mt-8 grid gap-[1.125rem] min-[701px]:grid-cols-2", s.items.length % 2 === 0 && s.items.length <= 4 ? "" : "lg:grid-cols-3")}>
            {s.items.map((item, j) => (
              <li key={item.key} className="glass relative overflow-hidden">
                <div className="relative aspect-[4/3] overflow-hidden bg-paper-2">
                  {item.image && <Img src={item.image.src} alt={item.image.alt} sizes="33vw" />}
                  <PhotoButton hasPhoto={!!item.image} label={t("Choose a photo for card {value} (optional)", { value: j + 1 })} onClick={() => pick({ key: s.key, kind: "card", cardKey: item.key })} />
                  {item.image && (
                    <button
                      type="button"
                      style={CHROME_STYLE}
                      onClick={() => setItem(item.key, { image: null })}
                      className="absolute top-3 right-3 z-10 rounded-full bg-card/95 px-3 py-1 text-[0.75rem] shadow-card"
                    >{t("Remove photo")}</button>
                  )}
                </div>
                <div className={item.image ? "p-6" : "p-8 max-[520px]:p-6"}>
                  <InlineText
                    as="h3"
                    className="block text-[1.25rem] leading-[1.15] font-bold"
                    value={inLang(lang, item.titleKa, item.titleEn, item.titleRu)}
                    placeholder={ph(item.titleKa, item.titleEn, t("Card title"))}
                    label={t("Card {value} title ({who})", { value: j + 1, who })}
                    maxLength={80}
                    onChange={(v) => setItem(item.key, ka ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
                    {...common}
                  />
                  <InlineText
                    as="p"
                    className="mt-3 block text-[1rem] leading-[1.55] text-[#e6e2d8]"
                    value={inLang(lang, item.textKa, item.textEn, item.textRu)}
                    placeholder={ph(item.textKa, item.textEn, t("Short text (optional)"))}
                    label={t("Card {value} text ({who})", { value: j + 1, who })}
                    maxLength={300}
                    multiline
                    onChange={(v) => setItem(item.key, ka ? { textKa: v } : lang === "en" ? { textEn: v } : { textRu: v })}
                    {...common}
                  />
                  {s.items.length > 1 && (
                    <button
                      type="button"
                      style={CHROME_STYLE}
                      onClick={() => update({ items: s.items.filter((c) => c.key !== item.key) })}
                      className="mt-4 inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[0.75rem] text-danger shadow-sm"
                    >
                      <Trash2 aria-hidden className="size-3.5" />{" "}{t("Remove card")}{" "}{j + 1}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {s.items.length < 12 && (
            <button
              type="button"
              style={CHROME_STYLE}
              onClick={() => update({ items: [...s.items, { key: newKey("card"), titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", image: null }] })}
              className="mt-6 inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3 text-[0.8rem] shadow-card"
            >
              <Plus aria-hidden className="size-4" />{" "}{t("Add card ({count}/12)", { count: s.items.length })}</button>
          )}
        </>
      );
    }
    default:
      return <PreviewSection section={s} lang={lang} update={update} onEdit={onStyle} />;
  }
}

/**
 * Built-in section types whose texts are edited in place, inside the website's own layout. Their
 * other settings (photo, look, links, adding or removing items) are in the side panel.
 */
const EDITED_IN_PLACE = new Set<SectionType>(["hero", "feature", "points", "stats", "steps", "faq", "team", "slider", "servicesOverview", "featuredProjects", "testimonials", "reviews", "contact"]);

/**
 * A section type edited in the side panel: its real look (or a placeholder for frames) and an edit
 * button. The built-in types' texts are edited right in that look.
 */
function PreviewSection({ section: s, lang, update, onEdit }: { section: Section; lang: Lang; update: (patch: Partial<Section>) => unknown; onEdit: () => void }) {
  const t = useT();
  const added = useAddedLanguage();
  const inPlace = EDITED_IN_PLACE.has(s.type);
  const preview = toPreviewBlock(s, lang, { editing: inPlace });
  const frame = s.type === "video" ? t("Video: {link}", { link: s.url.trim() || t("no link yet") }) : s.type === "embed" ? t("Map: {title}", { title: inLang(lang, s.titleKa, s.titleEn || s.titleKa, s.titleRu || s.titleEn || s.titleKa) || t("no map yet") }) : null;
  const ed = inPlace ? makeTextEditing(s, lang, update, t, added) : undefined;
  const body = preview ? BlockBody({ block: preview, pageTitle: "", align: s.style.align, night: s.style.surface === "night", ed }) : null;
  return (
    <div>
      {frame ? (
        <div className="grid aspect-video place-items-center border border-dashed border-line-strong bg-paper-2 px-4 text-center text-[0.9rem] text-muted">
          <p className="max-w-full truncate">{frame}</p>
        </div>
      ) : body && ed ? (
        // Editable in place: its links and buttons are drawn as plain text, so nothing leaves the editor.
        body
      ) : body ? (
        // A preview only: its links and buttons must not leave the editor (unsaved changes would be lost).
        <div inert className="pointer-events-none select-none">
          {body}
        </div>
      ) : (
        <p className="border border-dashed border-line-strong py-8 text-center text-[0.9rem] text-muted">{t("Empty section: {section}.", { section: sectionName(s, t) })}</p>
      )}
      <button
        type="button"
        style={CHROME_STYLE}
        onClick={onEdit}
        className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3 text-[0.8rem] shadow-card"
      >
        <SlidersHorizontal aria-hidden className="size-4" />{" "}{t("Edit this section")}</button>
    </div>
  );
}
