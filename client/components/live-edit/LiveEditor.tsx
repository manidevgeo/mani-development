"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, History, ImagePlus, Palette, Play, SlidersHorizontal, SquarePlus, X } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { PageHistory, RestoreNoticeBox } from "@/components/admin/PageHistory";
import {
  EditOnly,
  FIXED_SECTION_NOTE,
  sectionName,
  allowedMove,
  applyPicked,
  fromBlock,
  lockedTop,
  pickerInitial as initialFor,
  sectionFields,
  toBlockInput,
  validateSection,
  blankCard,
  newSection,
  type CardItem,
  type PickTarget,
  type Section,
} from "@/components/admin/PageSections";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { PageColorsPanel, SectionStylePanel } from "@/components/admin/StyleControls";
import { BlockBody, CARD_PAD, KIND, blockAlign, containerClass } from "@/components/sections/PageBlocks";
import { PageIntro } from "@/components/sections/PageIntro";
import { buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { BoxFill } from "@/components/ui/BoxFill";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, ApiError, errorsFrom, type AdminPage, type ApiImage, type LoadedVersion, type PageInput, type RestoreNotice, type SeoFields, type SessionRole } from "@/lib/api";
import { useLocale } from "@/i18n/client";
import { hasLocale, type Locale } from "@/i18n/config";
import { addedPath } from "@/lib/box-images";
import { cardIn, moveItem } from "@/lib/card-order";
import { cx } from "@/lib/format";
import { isIconName } from "@/lib/icons";
import { applyLoaded, isEmptyNotice, loadedSaveFields } from "@/lib/page-history";
import { toPreviewBlock } from "@/lib/section-preview";
import { ALIGN_CLASS, CHROME_STYLE, PADDING_CLASS, SURFACE_CLASS, cleanPageStyle, pageColorStyle, sectionColorStyle, textStyle, boxProps, patchElement, type ElementStyle, type PageStyle, type SectionStyle } from "@/lib/style";
import { languageName, Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { reworded, standIn, takeApart } from "@/lib/added-language";
import type { LiveSlots } from "@/components/site-edit/SiteEdit";
import { AddedLanguageProvider, useAddedLanguage } from "./AddedLanguage";
import { BarButton, EditorBar } from "./EditorBar";
import { InlineText } from "./InlineText";
import { useRefusals } from "./refusals";
import type { Looks } from "./looks";
import { SelectionBar } from "./SelectionBar";
import { siteLabel } from "./site-labels";
import { ShownLanguage } from "./ShownLanguage";
import { LANG_NAME, makeTextEditing } from "./TextEditing";
import { useSitePhoto } from "./use-site-photo";
import { useKeepOnPage, useSiteStore } from "./use-site-store";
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

/** Which photo of a section a place on the page is ("image", "images.2", "items.<card>.image", "columns.<column>.items.<piece>.image"). */
function photoTarget(key: string, path: string): PickTarget | null {
  if (path === "image") return { key, kind: "image" };
  const slot = /^images\.(\d+)$/.exec(path);
  if (slot) return { key, kind: "slot", index: Number(slot[1]) };
  const card = /^items\.([^.]+)\.image$/.exec(path);
  if (card) return { key, kind: "card", cardKey: card[1] };
  const piece = /^columns\.[^.]+\.items\.([^.]+)\.image$/.exec(path);
  return piece ? { key, kind: "element", elementKey: piece[1] } : null;
}

/** What a new text container says until the admin writes in it. */
const NEW_TEXT = { ka: "ახალი ტექსტი", en: "New text", ru: "Новый текст" };
const CARDS_MAX = 12;
/** The API's limits. */
const SECTIONS_MAX = 60;

type Panel = { kind: "section"; key: string } | { kind: "page" } | null;

/** Edit the page in place, in its real look. Saving keeps the editor open; `onClose(true)` when anything was saved. */
export function LiveEditor({ pageId, role, slots, onClose }: { pageId: string; role: SessionRole; /** What the website drew for the live sections. */ slots: LiveSlots; onClose: (saved: boolean) => void }) {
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

  /** The language on the page: a built-in one, or the code of one added to the website. It starts in the page's own. */
  const pageLocale = useLocale();
  const [shownLang, setShownLang] = useState<string>(hasLocale(pageLocale) ? pageLocale : "ka");
  const language = drafts.languages.find((l) => l.code === shownLang);
  const added = useMemo(() => (language ? { code: language.code, name: languageName(language, t) } : null), [language, t]);
  // An added language is drawn from the page's stand-in, as its English (lib/added-language.ts).
  const lang: Lang = language ? "en" : (shownLang as Lang);
  const [panel, setPanel] = useState<Panel>(null);
  const site = useSiteStore({ role, drafts, language: { code: shownLang, name: added?.name ?? t(LANG_NAME[lang]), added: language?.baseLocale ?? null } });
  useKeepOnPage();
  const sayRefused = useRefusals(site);
  const sitePhoto = useSitePhoto(site);
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  // Saved at least once since opening: closing the editor then shows the page as saved.
  const [savedOnce, setSavedOnce] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [spots, setSpots] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  // What loading a version left out; shown until the next save or load.
  const [notice, setNotice] = useState<RestoreNotice | null>(null);
  // Counts loaded versions, so the page's own in-place texts show the loaded text (they re-read only on a new key).
  const [loads, setLoads] = useState(0);

  /** Each saved map's section → the map the website drew, as long as its address is unchanged. */
  const maps = useMemo(() => {
    const drawn = [...slots.values()].filter((x) => x.type === "embed");
    const shownMaps = baseline ? (JSON.parse(baseline) as Draft).sections.filter((s) => s.type === "embed" && !s.style.hidden) : [];
    return new Map(shownMaps.map((s, i) => [s.key, (url: string) => (s.type === "embed" && s.url === url ? drawn[i]?.node : undefined)] as const));
  }, [slots, baseline]);

  const pageDirty = draft !== null && JSON.stringify(draft) !== baseline;
  const dirty = draft !== null && (pageDirty || drafts.dirty || site.dirty);

  // The page's translations, known before anything is reworded so that they can follow the text.
  const languageCount = drafts.languages.length;
  useEffect(() => {
    if (adopted && languageCount) drafts.loadAll(toInput(fromPage(adopted))).catch(() => {});
  }, [adopted, drafts, languageCount]);

  // A page opened in an added language is edited in it, once its translations are here.
  const opened = useRef(false);
  const startIn = drafts.languages.find((l) => l.code === pageLocale)?.code;
  useEffect(() => {
    if (opened.current || !adopted || !startIn) return;
    opened.current = true;
    drafts.loadAll(toInput(fromPage(adopted))).then(() => setShownLang(startIn)).catch(() => {});
  }, [adopted, drafts, startIn]);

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
        await drafts.loadAll([toInput(draft), site.texts()]);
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
  /** A container for texts: one more card in a section of cards, else a section of its own under this one. */
  const addContainer = (index: number) => {
    const section = draft.sections[index]!;
    const card: CardItem = { ...blankCard(), titleKa: NEW_TEXT.ka, titleEn: NEW_TEXT.en, titleRu: NEW_TEXT.ru };
    if (section.type === "cards" && section.items.length < CARDS_MAX) return update(section.key, { items: [...section.items, card] } as Partial<Section>);
    const made = newSection("cards");
    if (made.type !== "cards") return;
    setSections((list) => list.toSpliced(index + 1, 0, { ...made, items: [card], style: { ...made.style, elements: { [`items.${card.key}`]: { span: "full" } } } }));
  };
  const move = (from: number, to: number) =>
    setSections((list) => {
      const target = allowedMove(list, from, to);
      return target === null ? list : arrayMove(list, from, target);
    });

  /** The contact card whose icon is at `path`. */
  const cardOf = (scope: string, path: string) => {
    const key = /^cards\.([^.]+)\.icon$/.exec(path)?.[1];
    const section = key ? draft.sections.find((s) => s.key === scope) : undefined;
    return key && section?.type === "contact" ? { section, key } : null;
  };
  /** The looks behind the selection bar: a section's own, the page's, or the website's. */
  const looks: Looks = {
    get: (scope, path) => {
      if (scope === "site") return site.styleOf(path);
      const style = scope === "page" ? draft.style : draft.sections.find((s) => s.key === scope)?.style;
      if (path && path !== "section") return style?.elements?.[path];
      // The whole section: its color is a setting of its own, its height and photos a look.
      const own: ElementStyle = { ...style?.elements?.section, ...(style?.background ? { background: style.background } : {}) };
      return Object.keys(own).length ? own : undefined;
    },
    set: (scope, path, patch) => {
      if (scope === "site") return site.setStyle(path, patch);
      // A contact card keeps its icon itself (the admin panel's form has the same choice).
      const card = cardOf(scope, path);
      if (card && "icon" in patch) {
        const { icon, ...rest } = patch;
        if (isIconName(icon)) update(scope, { cards: card.section.cards.map((c) => (c.key === card.key ? { ...c, icon } : c)) } as Partial<Section>);
        patch = rest;
      }
      const change = <T extends PageStyle | SectionStyle>(style: T): T => {
        if (path && path !== "section") return { ...style, elements: patchElement(style.elements, path, patch) };
        const { background, ...rest } = patch;
        return {
          ...style,
          ...(background === undefined ? {} : { background }),
          ...(Object.keys(rest).length ? { elements: patchElement(style.elements, "section", rest) } : {}),
        };
      };
      setDraft((d) =>
        d && (scope === "page" ? { ...d, style: change(d.style) } : { ...d, sections: d.sections.map((s) => (s.key === scope ? { ...s, style: change(s.style) } : s)) }),
      );
    },
    can: (scope) => scope !== "site" || site.canStyle,
    name: (scope, path, label) => (scope === "site" ? siteLabel(path, t) : path && path !== "section" ? t(label) : scope === "page" ? t("Page") : t("Section")),
    icon: (scope, path) => {
      const card = cardOf(scope, path);
      return card?.section.cards.find((c) => c.key === card.key)?.icon;
    },
    photo: (scope, path) => {
      if (scope === "site") return sitePhoto.choose(path);
      const target = photoTarget(scope, path);
      return target && (() => setPicking(target));
    },
    move: (scope, path) => {
      if (scope === "site") {
        const list = site.listOf(path);
        return list ? { list: `site ${list}`, to: (other) => site.moveCard(path, other) } : null;
      }
      const section = draft.sections.find((s) => s.key === scope);
      const card = cardIn(section, path);
      return card && {
        list: `${scope} ${card.field}`,
        to: (other) => {
          const place = cardIn(section, other);
          // Its look, photos and translations are kept by its own key, so they go with it.
          if (place) update(scope, { [card.field]: moveItem(card.items, card.index, place.index) } as Partial<Section>);
        },
      };
    },
    remove: (scope, path) => {
      const section = draft.sections.find((s) => s.key === scope);
      const key = /^items\.([^.]+)$/.exec(path)?.[1];
      if (section?.type !== "cards" || !key || !section.items.some((c) => c.key === key)) return null;
      // The last one takes its section with it, unless that has a title of its own.
      if (section.items.length > 1) return () => update(scope, { items: section.items.filter((c) => c.key !== key) } as Partial<Section>);
      return section.titleKa || section.titleEn || section.titleRu ? null : () => setSections((list) => list.filter((s) => s.key !== scope));
    },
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
      // The translations first, so the website never shows a new text without them.
      await drafts.save([body, site.texts()]);
      const refused = await site.save();
      if (pageDirty) {
        await api<AdminPage>(`/api/admin/pages/${pageId}`, { method: "PUT", body });
        // Stay in the editor. The saved draft is the new starting point; a version loaded from
        // History is now simply the saved page. Edits made while saving stay unsaved.
        const saved = { ...draft, restoredFrom: null };
        setBaseline(JSON.stringify(saved));
        setDraft((d) => (d ? { ...d, restoredFrom: null } : d));
      }
      setSavedOnce(true);
      setSaving(false);
      if (sayRefused(refused)) return;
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

  // A live section's items as the website drew them. A map is known by its section, as a page may have several.
  const liveOf = (s: Section): ReactNode => (s.type === "embed" ? maps.get(s.key)?.(s.url) : [...slots.values()].find((x) => x.type === s.type)?.node);

  const byLang = (ka: string, en: string, ru: string) => inLang(lang, ka, en, ru);
  const who = added?.name ?? t(LANG_NAME[lang]);
  const pageLook = (path: string) => ({ scope: "page", path, style: textStyle(draft.style.elements?.[path]), lang, resetKey: `${shownLang}-${loads}` });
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
      <ShownLanguage site={site}>
      <div style={colors} data-ed-scope="page" data-ed-box="" className={colors ? "page-has-colors" : undefined}>
        {top === 0 && (
          <PageIntro
            panel={{ ...boxProps(draft.style.elements?.panel), ...{ "data-ed-scope": "page", "data-ed-box": "panel", "data-ed-label": msg("Panel"), "data-ed-kind": "container" } }}
            fill={(lead) => (
              <BoxFill images={draft.style.elements?.panel?.images} marks={(i) => ({ "data-ed-scope": "page", "data-ed-added": addedPath("panel", i) })}>
                {lead}
              </BoxFill>
            )}
            eyebrow={
              editsHeadline ? (
                <InlineText
                  value={byLang(shown.eyebrowKa, shown.eyebrowEn, shown.eyebrowRu)}
                  placeholder={byLang(t(eyebrowHint), shown.eyebrowKa || t(eyebrowHint), shown.eyebrowEn || shown.eyebrowKa || t(eyebrowHint))}
                  label={t("Small line above the heading ({value})", { value: who })}
                  maxLength={80}
                  onChange={(v) => set(lang === "ka" ? { eyebrowKa: v } : lang === "en" ? { eyebrowEn: v } : { eyebrowRu: v })}
                  {...pageLook("eyebrow")}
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
                  {...pageLook("headline")}
                />
              ) : (
                <InlineText
                  value={byLang(shown.titleKa, shown.titleEn, shown.titleRu)}
                  placeholder={byLang(t("Page title"), shown.titleKa || t("Page title"), shown.titleEn || shown.titleKa || t("Page title"))}
                  label={t("Page title ({value})", { value: who })}
                  maxLength={120}
                  onChange={(v) => set(lang === "ka" ? { titleKa: v } : lang === "en" ? { titleEn: v } : { titleRu: v })}
                  {...pageLook("headline")}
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
                {...pageLook("intro")}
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
          <SortableList ids={draft.sections.map((s) => s.key)} onMove={move}>
            {draft.sections.map((s, i) => (
              <SortableItem key={s.key} id={s.key}>
                {(handle) => (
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
                      onAddContainer={draft.sections.length < SECTIONS_MAX ? () => addContainer(i) : undefined}
                      live={liveOf(s)}
                    />
                )}
              </SortableItem>
            ))}
          </SortableList>
          {draft.sections.length === 0 && (
            <p style={CHROME_STYLE} className="shell rounded-md border border-dashed border-line-strong py-12 text-center text-muted">{role.siteOnly ? t("No sections yet. Someone with the admin panel can add them.") : t("No sections yet. Add them in the admin panel (“Open in admin editor” below).")}</p>
          )}
        </article>
      </div>
      </ShownLanguage>
      </AddedLanguageProvider>

      <EditorBar
        languages={drafts.languages}
        shownLang={shownLang}
        onLanguage={(code) => void showLanguage(code)}
        dirty={dirty}
        saving={saving}
        problems={errorCount}
        adminHref={role.siteOnly ? undefined : `/admin/pages/${pageId}/edit`}
        onSave={() => void save()}
        onClose={cancel}
      >
        <BarButton onClick={() => setPanel({ kind: "page" })} icon={Palette} pressed={panel?.kind === "page"}>{t("Page colors")}</BarButton>
        <BarButton onClick={() => setSpots((s) => !s)} icon={ImagePlus} pressed={spots}>{t("Places for photos")}</BarButton>
        <BarButton onClick={() => setHistoryOpen(true)} icon={History} pressed={historyOpen}>{t("History")}</BarButton>
      </EditorBar>

      {/* Side panel: one section's settings, or the page colors */}
      {panel && (
        <aside
          style={CHROME_STYLE}
          data-ed-chrome=""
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
                <EditOnly>
                  <SectionSettings section={panelSection} update={(patch) => update(panelSection.key, patch)} pick={setPicking} errorFor={(field) => errors[`blocks.${panelIndex}.${field}`]} />
                </EditOnly>
                {!role.siteOnly && <p className="text-[0.8rem] text-muted">
                  {t("Other sections and cards are added and deleted in the admin panel.")}{" "}
                  <a href={`/admin/pages/${pageId}/edit`} className="underline underline-offset-2 hover:text-ink">{t("Open in admin editor")}</a>
                </p>}
                <SectionStylePanel bare value={panelSection.style} page={draft.style} onChange={(patch) => updateStyle(panelSection.key, patch)} />
              </>
            )}
          </div>
        </aside>
      )}

      {/* Dialogs use the editing palette, not the page's colors */}
      <div style={CHROME_STYLE} data-ed-chrome="">
        {sitePhoto.picker}
        <ImagePicker
          open={picking !== null}
          onClose={() => setPicking(null)}
          multiple={picking?.kind === "gallery"}
          initial={pickerInitial}
          onSelect={onPicked}
          title={picking?.kind === "gallery" ? t("Select photos") : t("Choose a photo")}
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
      <SelectionBar looks={looks} spots={spots} />
    </Translations>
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
  /** Left out when the page can hold no more sections. */
  onAddContainer?: () => void;
  /** What the website shows for a live section. */
  live: ReactNode;
};

/** One section, in its real look, with text editable in place and a small tool bar on hover/focus. */
function LiveSection(props: LiveSectionProps) {
  const t = useT();
  const { section: s, index, count, top, dragHandle, selected, problems } = props;
  const label = `${index + 1} · ${sectionName(s, t)}`;
  const fixed = index < top;
  return (
    <section
      data-ed-scope={s.key}
      data-ed-box=""
      data-ed-kind={s.type === "hero" ? "opening" : "band"}
      {...(s.type === "hero" ? { style: sectionColorStyle(s.style) } : boxProps(s.style.elements?.section, sectionColorStyle(s.style)))}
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
        data-ed-chrome=""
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
        {props.onAddContainer && <Tool label={t("New text container at section {value}", { value: index + 1 })} icon={SquarePlus} onClick={props.onAddContainer} />}
        {fixed && <span className="px-1.5 text-[0.72rem] text-muted">{t(FIXED_SECTION_NOTE)}</span>}
      </div>
      {problems.length > 0 && (
        <div style={CHROME_STYLE} role="alert" className="shell mt-10 mb-3 bg-danger-soft px-3 py-2 text-left text-[0.85rem] text-danger">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      <BoxFill section images={s.type === "hero" ? undefined : s.style.elements?.section?.images} marks={(i) => ({ "data-ed-scope": s.key, "data-ed-added": addedPath("section", i) })}>
        <div className={containerClass(s.style.width, KIND[s.type])}>
          <SectionContent {...props} />
        </div>
      </BoxFill>
    </section>
  );
}

function Tool({ label, icon: Icon, onClick, disabled, pressed }: { label: string; icon: typeof X; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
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
        pressed ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2",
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
      data-ed-chrome=""
      aria-label={label}
      className="absolute right-3 bottom-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-card/95 px-3 text-[0.8rem] shadow-card hover:bg-card"
    >
      <ImagePlus aria-hidden className="size-4" /> {hasPhoto ? t("Change photo") : t("Add photo")}
    </button>
  );
}

/** The section as the website draws it, with its texts as fields. */
function SectionContent({ section: s, lang, update, pick, onStyle, live }: LiveSectionProps) {
  const t = useT();
  const added = useAddedLanguage();
  const ed = makeTextEditing(s, lang, update, t, added);
  const align = blockAlign(s.style.align);

  switch (s.type) {
    case "image":
      return (
        <figure>
          <div {...ed.box("frame", msg("Photo frame"), { aspectRatio: s.image ? `${s.image.width} / ${s.image.height}` : "16 / 9" }, "frame")} className="relative overflow-hidden rounded-[12px] bg-paper-2">
            {s.image && <Img marks={ed.photoMarks("image")} src={s.image.src} alt={s.image.alt} sizes="(min-width: 768px) 48rem, 100vw" />}
            <PhotoButton hasPhoto={!!s.image} label={t("Choose the photo for this section")} onClick={() => pick({ key: s.key, kind: "image" })} />
          </div>
          <figcaption className="mt-2 text-[0.85rem] text-muted">{ed.text("caption", { label: msg("Photo caption"), placeholder: msg("Caption (optional)"), maxLength: 200 })}</figcaption>
        </figure>
      );
    case "banner":
      return (
        <div className="relative isolate flex min-h-[clamp(22rem,50vw,34rem)] flex-col justify-end overflow-hidden bg-night text-white">
          {s.image && <Img marks={ed.photoMarks("image")} src={s.image.src} alt="" sizes="100vw" className="-z-10" />}
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
          <PhotoButton hasPhoto={!!s.image} label={t("Choose the banner photo")} onClick={() => pick({ key: s.key, kind: "image" })} />
          <div className="shell py-[clamp(2rem,6vw,4rem)]">
            <h2 className={cx("t-h2 max-w-[18ch] text-white", align)}>{ed.text("title", { label: msg("Banner title"), maxLength: 120 })}</h2>
            <p className={cx("t-lead mt-4 max-w-2xl text-white/85", align)}>
              {ed.text("text", { label: msg("Banner text"), placeholder: msg("Short text (optional)"), maxLength: 300, multiline: true })}
            </p>
            {/* The website's light button (gold on the website's skin); the label is edited here, the link in the settings. */}
            <span {...ed.box("button", msg("Button"), undefined, "button")} className={buttonClass("light", "lg", "mt-8")}>
              {ed.text("button.label", { label: msg("Button label"), placeholder: msg("Button label (optional)"), maxLength: 40 })}
            </span>
          </div>
        </div>
      );
    case "gallery":
      return (
        <div>
          {s.images.length ? (
            <ul className="grid grid-cols-2 gap-[clamp(0.5rem,1.2vw,1rem)] md:grid-cols-4">
              {s.images.map((img, j) => (
                <li key={img.id} className="relative aspect-[4/3] overflow-hidden rounded-[6px]">
                  <Img marks={ed.photoMarks(`images.${j}`)} src={img.src} alt={img.alt} sizes="25vw" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="border border-dashed border-line-strong py-10 text-center text-muted">{t("No photos yet (choose 2 to 30).")}</p>
          )}
          <button
            type="button"
            style={CHROME_STYLE}
            data-ed-chrome=""
            onClick={() => pick({ key: s.key, kind: "gallery" })}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3 text-[0.8rem] shadow-card"
          >
            <ImagePlus aria-hidden className="size-4" />{" "}{t("Choose photos ({count})", { count: s.images.length })}</button>
        </div>
      );
    case "textImage":
      return (
        <div className="grid items-center gap-[clamp(1.5rem,4vw,4rem)] lg:grid-cols-12">
          <div {...ed.box("frame", msg("Photo frame"), undefined, "frame")} className={cx("relative aspect-[4/3] overflow-hidden rounded-[12px] bg-paper-2 lg:col-span-6", s.imageSide === "left" ? "lg:order-1" : "lg:order-2")}>
            {s.image && <Img marks={ed.photoMarks("image")} src={s.image.src} alt={s.image.alt} sizes="(min-width: 1024px) 48vw, 100vw" />}
            <PhotoButton hasPhoto={!!s.image} label={t("Choose the photo for this section")} onClick={() => pick({ key: s.key, kind: "image" })} />
          </div>
          <div className={cx("lg:col-span-6", s.imageSide === "left" ? "lg:order-2 lg:ps-4" : "lg:order-1 lg:pe-4")}>
            <h2 className="t-h2">{ed.text("title", { label: msg("Title"), placeholder: msg("Title (optional)"), maxLength: 120 })}</h2>
            <div className="mt-6">{ed.doc("doc", { label: msg("Text"), className: "space-y-4 leading-[1.75] text-ink-soft" })}</div>
          </div>
        </div>
      );
    case "cards":
      return (
        <>
          <h2 className={cx("t-h2 max-w-[20ch]", align)}>{ed.text("title", { label: msg("Title"), placeholder: msg("Section title (optional)"), maxLength: 120 })}</h2>
          {/* As the website draws them: dark glass cards, paired when there are two or four, otherwise
              rows of three. A card's photo slot shows while it has none, so one can be chosen. */}
          <ul className={cx("mt-8 grid gap-[1.125rem] min-[701px]:grid-cols-2", s.items.length % 2 === 0 && s.items.length <= 4 ? "" : "lg:grid-cols-3")}>
            {s.items.map((item, j) => (
              <li key={item.key} {...ed.box(`items.${j}`, msg("Card"))} className={cx("glass relative overflow-hidden", !item.image && CARD_PAD)}>
                <BoxFill images={ed.look(`items.${j}`)?.images} marks={(n) => ed.addedMarks(`items.${j}`, n)}>
                {/* A card without a photo of its own: "Add photo" on the card asks where it goes. */}
                {item.image && <div {...ed.box(`items.${j}.frame`, msg("Photo frame"), undefined, "frame")} className="relative aspect-[4/3] overflow-hidden bg-paper-2">
                  {item.image && <Img marks={ed.photoMarks(`items.${j}.image`)} src={item.image.src} alt={item.image.alt} sizes="33vw" />}
                  <PhotoButton hasPhoto={!!item.image} label={t("Choose a photo for card {value} (optional)", { value: j + 1 })} onClick={() => pick({ key: s.key, kind: "card", cardKey: item.key })} />
                </div>}
                <div className={item.image ? "p-6" : undefined}>
                  <h3 className="text-[1.25rem] leading-[1.15] font-bold">{ed.text(`items.${j}.title`, { label: msg("Card title"), maxLength: 80 })}</h3>
                  <p className="mt-3 text-[1rem] leading-[1.55] text-[#e6e2d8]">
                    {ed.text(`items.${j}.text`, { label: msg("Card text"), placeholder: msg("Short text (optional)"), maxLength: 300, multiline: true })}
                  </p>
                </div>
                </BoxFill>
              </li>
            ))}
          </ul>
        </>
      );
    case "video":
      // The player's cover as visitors see it; the video itself isn't loaded while editing.
      return (
        <div className="relative aspect-video overflow-hidden bg-[var(--brand-black)] p-[clamp(1rem,3vw,2rem)] text-white">
          <span className="absolute end-[clamp(1rem,3vw,2rem)] bottom-[clamp(1rem,3vw,2rem)] grid size-[clamp(3.5rem,8vw,5rem)] place-items-center border border-gold text-gold">
            <Play aria-hidden strokeWidth={1.5} className="size-1/3 translate-x-[6%]" />
          </span>
          <p className="t-meta truncate text-white/60">{t("Video: {link}", { link: s.url.trim() || t("no link yet") })}</p>
          <p className="absolute start-[clamp(1rem,3vw,2rem)] bottom-[clamp(1rem,3vw,2rem)] max-w-[60%] text-[clamp(1.05rem,0.9rem+0.8vw,1.5rem)] leading-snug">
            {ed.text("caption", { label: msg("Video caption"), placeholder: msg("Caption (optional)"), maxLength: 200 })}
          </p>
        </div>
      );
    case "embed":
      return live ? (
        // The map would take every click for itself.
        <div inert className="pointer-events-none">{live}</div>
      ) : (
        <p className="grid aspect-video place-items-center border border-dashed border-line-strong bg-paper-2 px-4 text-center text-[0.9rem] text-muted">
          {t("Map: {title}", { title: s.url.trim() ? t("shown after saving") : t("no map yet") })}
        </p>
      );
    default: {
      const preview = toPreviewBlock(s, lang, { editing: true });
      const body = preview && BlockBody({ block: preview, pageTitle: "", align: s.style.align, night: s.style.surface === "night", ed, live });
      return (
        body || (
          <button type="button" onClick={onStyle} className="w-full border border-dashed border-line-strong py-8 text-center text-[0.9rem] text-muted">
            {t("Empty section: {section}.", { section: sectionName(s, t) })}
          </button>
        )
      );
    }
  }
}
