// The live editor's preview of a section: the editor's three-language state turned into what a
// visitor would see in one language (Russian → English → Georgian fallback, as the API does).
// Only type imports and `.ts` siblings, so `npm test` can load it.
import type { Element, Section } from "@/components/admin/PageSections";
import type { Locale } from "@/i18n/config";
import type { PublicBlock, PublicElement, RichTextDoc } from "./api.ts";
import { isEmptyDoc } from "./richtext.ts";
import { elementsByIndex } from "./section-elements.ts";

function pickText(lang: Locale, ka: string, en: string, ru: string): string {
  const k = ka.trim();
  const e = en.trim() || k;
  return lang === "ka" ? k : lang === "en" ? e : ru.trim() || e;
}

function pickDoc(lang: Locale, ka: RichTextDoc | null, en: RichTextDoc | null, ru: RichTextDoc | null): RichTextDoc | null {
  const usable = (d: RichTextDoc | null) => (d && !isEmptyDoc(d) ? d : null);
  const k = usable(ka);
  const e = usable(en) ?? k;
  return lang === "ka" ? k : lang === "en" ? e : (usable(ru) ?? e);
}

/** A button or link: shown only with both a label (in this language, after fallback) and a link. */
function labelledLink(label: string, href: string): { label: string; href: string } | null {
  const h = href.trim();
  return label && h ? { label, href: h } : null;
}

const NO_DOC: RichTextDoc = { type: "doc", content: [] };

/** One simple element (also a whole heading, text, image, button or list section); null when empty (never while editing). */
function previewElement(e: Element, lang: Locale, editing: boolean): PublicElement | null {
  switch (e.type) {
    case "heading": {
      const text = pickText(lang, e.textKa, e.textEn, e.textRu);
      return text || editing ? { type: "heading", level: e.level, text } : null;
    }
    case "text": {
      const doc = pickDoc(lang, e.docKa, e.docEn, e.docRu);
      return doc || editing ? { type: "text", doc: doc ?? NO_DOC } : null;
    }
    case "image":
      // While editing, a missing photo shows as an empty frame (PageBlocks ElementView).
      return e.image || editing ? { type: "image", image: e.image as NonNullable<typeof e.image>, caption: pickText(lang, e.captionKa, e.captionEn, e.captionRu) } : null;
    case "button": {
      const items = e.items
        .map((i) => ({ label: pickText(lang, i.labelKa, i.labelEn, i.labelRu), href: i.href.trim(), look: i.look, newTab: i.newTab }))
        .filter((i) => editing || (i.label && i.href));
      return items.length ? { type: "button", items } : null;
    }
    case "list": {
      const items = e.items.map((i) => pickText(lang, i.textKa, i.textEn, i.textRu)).filter((text) => editing || text);
      return items.length ? { type: "list", ordered: e.ordered, items } : null;
    }
  }
}

/**
 * What a visitor would see for this section in `lang`, or null (nothing to show, or a video/map frame).
 * `editing`: for the live editor's in-place editing. Nothing is left
 * out (empty texts, items, links and buttons stay, so they show as placeholders and the items line
 * up with the editor's).
 */
export function toPreviewBlock(section: Section, lang: Locale, { editing = false }: { editing?: boolean } = {}): PublicBlock | null {
  // The looks of single texts and cards are kept by item key in the editors, drawn by place.
  const { elements, ...look } = section.style;
  const base = { id: section.key, style: { ...look, ...elementsByIndex(section, elements) } };
  const t = (ka: string, en: string, ru: string) => pickText(lang, ka, en, ru);
  const link = (label: string, href: string) => (editing ? { label, href: href.trim() } : labelledLink(label, href));
  switch (section.type) {
    case "heading":
    case "text":
    case "image":
    case "button":
    case "list": {
      const element = previewElement(section, lang, editing);
      return element ? ({ ...base, ...element } as PublicBlock) : null;
    }
    case "banner":
      return section.image
        ? {
            ...base,
            type: "banner",
            image: section.image,
            title: t(section.titleKa, section.titleEn, section.titleRu),
            text: t(section.textKa, section.textEn, section.textRu),
            button: section.buttonHref.trim() ? { label: t(section.buttonLabelKa, section.buttonLabelEn, section.buttonLabelRu), href: section.buttonHref.trim() } : null,
          }
        : null;
    case "gallery":
      return section.images.length ? { ...base, type: "gallery", images: section.images } : null;
    case "textImage": {
      const doc = pickDoc(lang, section.docKa, section.docEn, section.docRu);
      return section.image && doc ? { ...base, type: "textImage", image: section.image, imageSide: section.imageSide, title: t(section.titleKa, section.titleEn, section.titleRu), doc } : null;
    }
    case "cards":
      return {
        ...base,
        type: "cards",
        title: t(section.titleKa, section.titleEn, section.titleRu),
        items: section.items.map((i) => ({ title: t(i.titleKa, i.titleEn, i.titleRu), text: t(i.textKa, i.textEn, i.textRu), image: i.image })),
      };
    case "quote": {
      const text = t(section.textKa, section.textEn, section.textRu);
      return text || editing ? { ...base, type: "quote", text, source: t(section.sourceKa, section.sourceEn, section.sourceRu) } : null;
    }
    case "divider":
      return { ...base, type: "divider", variant: section.variant, size: section.size };
    case "video":
    case "embed":
      // A live frame inside the editor would capture clicks; the editor shows a placeholder instead.
      return null;
    case "columns":
      return {
        ...base,
        type: "columns",
        columns: section.columns.map((c) => ({ items: c.items.map((e) => previewElement(e, lang, editing)).filter((e): e is PublicElement => e !== null) })),
      };
    case "feature": {
      const doc = pickDoc(lang, section.docKa, section.docEn, section.docRu);
      const title = t(section.titleKa, section.titleEn, section.titleRu);
      if (!doc && !title && !editing) return null;
      return {
        ...base,
        type: "feature",
        imageSide: section.imageSide,
        image: section.image,
        imageKey: section.image ? null : section.imageKey,
        imageAlt: t(section.imageAltKa, section.imageAltEn, section.imageAltRu),
        eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu),
        title,
        doc: doc ?? { type: "doc", content: [] },
        quote: t(section.quoteKa, section.quoteEn, section.quoteRu),
        quoteSource: t(section.quoteSourceKa, section.quoteSourceEn, section.quoteSourceRu),
        look: section.look,
        points: section.points.map((i) => ({ title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu) })),
        stats: section.stats.map((i) => ({ value: t(i.valueKa, i.valueEn, i.valueRu), label: t(i.labelKa, i.labelEn, i.labelRu) })),
        link: link(t(section.linkLabelKa, section.linkLabelEn, section.linkLabelRu), section.linkHref),
      };
    }
    case "hero":
      return {
        ...base,
        type: "hero",
        tagline: t(section.taglineKa, section.taglineEn, section.taglineRu),
        title: t(section.titleKa, section.titleEn, section.titleRu),
        lead: t(section.leadKa, section.leadEn, section.leadRu),
        primary: link(t(section.primaryLabelKa, section.primaryLabelEn, section.primaryLabelRu), section.primaryHref),
        secondary: link(t(section.secondaryLabelKa, section.secondaryLabelEn, section.secondaryLabelRu), section.secondaryHref),
        facts: section.facts.map((i) => ({ label: t(i.labelKa, i.labelEn, i.labelRu), value: t(i.valueKa, i.valueEn, i.valueRu) })),
        photos: section.images,
      };
    case "servicesOverview":
      // Live: the website lists the services beside this text; the editor shows a placeholder.
      return {
        ...base,
        type: "servicesOverview",
        eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu),
        title: t(section.titleKa, section.titleEn, section.titleRu),
        lead: t(section.leadKa, section.leadEn, section.leadRu),
        linkLabel: t(section.linkLabelKa, section.linkLabelEn, section.linkLabelRu),
        image: section.image,
        imageKey: section.image ? null : section.imageKey,
        imageAlt: t(section.imageAltKa, section.imageAltEn, section.imageAltRu),
      };
    case "slider":
      return { ...base, type: "slider" };
    case "featuredProjects":
      return { ...base, type: "featuredProjects", eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu), title: t(section.titleKa, section.titleEn, section.titleRu) };
    case "testimonials":
      return { ...base, type: "testimonials", eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu) };
    case "reviews":
      return { ...base, type: "reviews", title: t(section.titleKa, section.titleEn, section.titleRu) };
    case "points":
      return {
        ...base,
        type: "points",
        eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu),
        title: t(section.titleKa, section.titleEn, section.titleRu),
        lead: t(section.leadKa, section.leadEn, section.leadRu),
        note: t(section.noteKa, section.noteEn, section.noteRu),
        layout: section.layout,
        look: section.look,
        items: section.items.map((i) => ({ title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu), extra: t(i.extraKa, i.extraEn, i.extraRu) })),
      };
    case "stats":
      return {
        ...base,
        type: "stats",
        label: t(section.labelKa, section.labelEn, section.labelRu),
        items: section.items.map((i) => ({ value: t(i.valueKa, i.valueEn, i.valueRu), label: t(i.labelKa, i.labelEn, i.labelRu), note: t(i.noteKa, i.noteEn, i.noteRu) })),
      };
    case "steps":
      return {
        ...base,
        type: "steps",
        eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu),
        title: t(section.titleKa, section.titleEn, section.titleRu),
        marker: section.marker,
        items: section.items.map((i) => ({ label: t(i.labelKa, i.labelEn, i.labelRu), title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu) })),
      };
    case "faq":
      return { ...base, type: "faq", title: t(section.titleKa, section.titleEn, section.titleRu), items: section.items.map((i) => ({ q: t(i.qKa, i.qEn, i.qRu), a: t(i.aKa, i.aEn, i.aRu) })) };
    case "team":
      // Live sections: the website fills in the people or services; the editor shows a placeholder.
      return { ...base, type: "team", eyebrow: t(section.eyebrowKa, section.eyebrowEn, section.eyebrowRu), title: t(section.titleKa, section.titleEn, section.titleRu) };
    case "servicesList":
      return { ...base, type: "servicesList" };
    case "projectsExplorer":
      return { ...base, type: "projectsExplorer" };
    case "contact":
      // Live: the website fills in the contact details, map and form; the editor shows a placeholder.
      return {
        ...base,
        type: "contact",
        detailsLabel: t(section.detailsLabelKa, section.detailsLabelEn, section.detailsLabelRu),
        formTitle: t(section.formTitleKa, section.formTitleEn, section.formTitleRu),
        cards: section.cards.map((c) => ({ source: c.source, icon: c.icon, title: t(c.titleKa, c.titleEn, c.titleRu), text: t(c.textKa, c.textEn, c.textRu), href: c.linkHref.trim() || null })),
        showMap: section.showMap,
        showRequest: section.showRequest,
      };
  }
}
