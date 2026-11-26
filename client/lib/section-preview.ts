// The live editor's preview of a section: the editor's three-language state turned into what a
// visitor would see in one language (Russian → English → Georgian fallback, as the API does).
// Only type imports and `.ts` siblings, so `npm test` can load it.
import type { Element, Section } from "@/components/admin/PageSections";
import type { Locale } from "@/i18n/config";
import type { PublicBlock, PublicElement, RichTextDoc } from "./api.ts";
import { isEmptyDoc } from "./richtext.ts";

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

/** One simple element (also a whole heading, text, image, button or list section); null when empty. */
function previewElement(e: Element, lang: Locale): PublicElement | null {
  switch (e.type) {
    case "heading": {
      const text = pickText(lang, e.textKa, e.textEn, e.textRu);
      return text ? { type: "heading", level: e.level, text } : null;
    }
    case "text": {
      const doc = pickDoc(lang, e.docKa, e.docEn, e.docRu);
      return doc ? { type: "text", doc } : null;
    }
    case "image":
      return e.image ? { type: "image", image: e.image, caption: pickText(lang, e.captionKa, e.captionEn, e.captionRu) } : null;
    case "button": {
      const items = e.items
        .map((i) => ({ label: pickText(lang, i.labelKa, i.labelEn, i.labelRu), href: i.href.trim(), look: i.look, newTab: i.newTab }))
        .filter((i) => i.label && i.href);
      return items.length ? { type: "button", items } : null;
    }
    case "list": {
      const items = e.items.map((i) => pickText(lang, i.textKa, i.textEn, i.textRu)).filter(Boolean);
      return items.length ? { type: "list", ordered: e.ordered, items } : null;
    }
  }
}

/** What a visitor would see for this section in `lang`, or null (nothing to show, or a video/map frame). */
export function toPreviewBlock(section: Section, lang: Locale): PublicBlock | null {
  const base = { id: section.key, style: section.style };
  const t = (ka: string, en: string, ru: string) => pickText(lang, ka, en, ru);
  switch (section.type) {
    case "heading":
    case "text":
    case "image":
    case "button":
    case "list": {
      const element = previewElement(section, lang);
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
      return text ? { ...base, type: "quote", text, source: t(section.sourceKa, section.sourceEn, section.sourceRu) } : null;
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
        columns: section.columns.map((c) => ({ items: c.items.map((e) => previewElement(e, lang)).filter((e): e is PublicElement => e !== null) })),
      };
  }
}
