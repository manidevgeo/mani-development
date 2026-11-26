"use client";

// The sections a page is built from (API_CONTRACTS §8.1): editor state, conversion to and from the
// API, browser-side checks, and one small form per section type.
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Columns3,
  Heading,
  Image as ImageIcon,
  ImagePlus,
  Images,
  LayoutGrid,
  List,
  MapPin,
  Minus,
  MousePointerClick,
  Pilcrow,
  Plus,
  Quote,
  RectangleHorizontal,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { BiField } from "@/components/admin/BiField";
import { IconButton } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Toggle } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { BiRichField } from "@/components/admin/RichTextEditor";
import type { AdminBlock, AdminElement, ApiImage, BlockInput, ButtonLook, DividerVariant, ElementInput, RichTextDoc, Size3 } from "@/lib/api";
import { extractIframeSrc, parseVideoUrl } from "@/lib/embeds";
import { isEmptyDoc, isSafeHref } from "@/lib/richtext";
import { DEFAULT_SECTION_STYLE, cleanSectionStyle, type SectionStyle } from "@/lib/style";

export type CardItem = { key: string; titleKa: string; titleEn: string; titleRu: string; textKa: string; textEn: string; textRu: string; image: ApiImage | null };
export type ButtonItem = { key: string; labelKa: string; labelEn: string; labelRu: string; href: string; look: ButtonLook; newTab: boolean };
export type ListItem = { key: string; textKa: string; textEn: string; textRu: string };

type HeadingBody = { key: string; type: "heading"; level: 2 | 3; textKa: string; textEn: string; textRu: string };
type TextBody = { key: string; type: "text"; docKa: RichTextDoc | null; docEn: RichTextDoc | null; docRu: RichTextDoc | null };
type ImageBody = { key: string; type: "image"; image: ApiImage | null; captionKa: string; captionEn: string; captionRu: string };
type ButtonBody = { key: string; type: "button"; items: ButtonItem[] };
type ListBody = { key: string; type: "list"; ordered: boolean; items: ListItem[] };

/** One element inside a columns section: a simple section body without a look of its own. */
export type Element = HeadingBody | TextBody | ImageBody | ButtonBody | ListBody;
export type ElementType = Element["type"];
export type Column = { key: string; items: Element[] };

type SectionBody =
  | HeadingBody
  | TextBody
  | ImageBody
  | {
      key: string;
      type: "banner";
      image: ApiImage | null;
      titleKa: string;
      titleEn: string;
      titleRu: string;
      textKa: string;
      textEn: string;
      textRu: string;
      buttonLabelKa: string;
      buttonLabelEn: string;
      buttonLabelRu: string;
      buttonHref: string;
    }
  | { key: string; type: "gallery"; images: ApiImage[] }
  | { key: string; type: "textImage"; image: ApiImage | null; imageSide: "left" | "right"; titleKa: string; titleEn: string; titleRu: string; docKa: RichTextDoc | null; docEn: RichTextDoc | null; docRu: RichTextDoc | null }
  | { key: string; type: "cards"; titleKa: string; titleEn: string; titleRu: string; items: CardItem[] }
  | ButtonBody
  | ListBody
  | { key: string; type: "quote"; textKa: string; textEn: string; textRu: string; sourceKa: string; sourceEn: string; sourceRu: string }
  | { key: string; type: "divider"; variant: DividerVariant; size: Size3 }
  | { key: string; type: "video"; url: string; captionKa: string; captionEn: string; captionRu: string }
  | { key: string; type: "embed"; url: string; titleKa: string; titleEn: string; titleRu: string; height: Size3 }
  | { key: string; type: "columns"; columns: Column[] };

/** One section in the editor: its content plus its style. */
export type Section = SectionBody & { style: SectionStyle };

export type SectionType = Section["type"];

type SectionGroup = "Basic" | "Media" | "Layout";

/** What the "Add section" chooser offers, by group, in order. */
export const SECTION_TYPES: { type: SectionType; group: SectionGroup; label: string; description: string; icon: LucideIcon }[] = [
  { type: "heading", group: "Basic", label: "Heading", description: "A section title (large or small) to structure the page.", icon: Heading },
  { type: "text", group: "Basic", label: "Text", description: "Paragraphs with bold, italic, links and bullet lists.", icon: Pilcrow },
  { type: "button", group: "Basic", label: "Buttons", description: "1–3 buttons or links in a row, e.g. “Call us” or “See projects”.", icon: MousePointerClick },
  { type: "list", group: "Basic", label: "List", description: "A bulleted or numbered list of short points.", icon: List },
  { type: "quote", group: "Basic", label: "Quote", description: "A highlighted quote with an optional author.", icon: Quote },
  { type: "divider", group: "Basic", label: "Divider or space", description: "A thin line, or empty space between sections.", icon: Minus },
  { type: "image", group: "Media", label: "Image", description: "One photo across the text column, with an optional caption.", icon: ImageIcon },
  { type: "gallery", group: "Media", label: "Gallery", description: "A grid of 2–30 photos; visitors can open each one larger.", icon: Images },
  { type: "banner", group: "Media", label: "Banner", description: "Full-width photo with a title, short text and an optional button.", icon: RectangleHorizontal },
  { type: "video", group: "Media", label: "Video", description: "A YouTube or Vimeo video, played on the page.", icon: Video },
  { type: "embed", group: "Media", label: "Map", description: "A Google map (paste the map's embed code or address).", icon: MapPin },
  { type: "textImage", group: "Layout", label: "Text and image", description: "Text on one side, a photo on the other.", icon: Columns2 },
  { type: "cards", group: "Layout", label: "Cards", description: "1–12 small cards, each with a title, short text and an optional photo.", icon: LayoutGrid },
  { type: "columns", group: "Layout", label: "Columns", description: "2 or 3 columns side by side, each with headings, text, photos, buttons or lists.", icon: Columns3 },
];

/** What can go inside a column. */
export const ELEMENT_TYPES: { type: ElementType; label: string; icon: LucideIcon }[] = [
  { type: "heading", label: "Heading", icon: Heading },
  { type: "text", label: "Text", icon: Pilcrow },
  { type: "image", label: "Image", icon: ImageIcon },
  { type: "button", label: "Buttons", icon: MousePointerClick },
  { type: "list", label: "List", icon: List },
];

export const sectionLabel = (type: SectionType) => SECTION_TYPES.find((s) => s.type === type)?.label ?? type;

/** The "Add section" choices, grouped. Used by the page form and the live editor. */
export function SectionChooserList({ onChoose }: { onChoose: (type: SectionType) => void }) {
  const groups: SectionGroup[] = ["Basic", "Media", "Layout"];
  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group} aria-label={group}>
          <h3 className="mb-2 text-[0.85rem] font-semibold text-ink-soft">{group}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {SECTION_TYPES.filter((t) => t.group === group).map((t) => (
              <li key={t.type}>
                <button
                  type="button"
                  onClick={() => onChoose(t.type)}
                  className="flex h-full w-full items-start gap-3 border border-line p-3 text-left hover:border-ink hover:bg-paper-2 focus-visible:border-ink"
                >
                  <t.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
                  <span>
                    <span className="block text-[0.9rem] font-medium">{t.label}</span>
                    <span className="block text-[0.8rem] text-muted">{t.description}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

let counter = 0;
export const newKey = (prefix = "s") => `${prefix}-${++counter}`;

const blankCard = (): CardItem => ({ key: newKey("card"), titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", image: null });
const blankButton = (): ButtonItem => ({ key: newKey("btn"), labelKa: "", labelEn: "", labelRu: "", href: "", look: "primary", newTab: false });
const blankListItem = (): ListItem => ({ key: newKey("li"), textKa: "", textEn: "", textRu: "" });
const blankColumn = (): Column => ({ key: newKey("col"), items: [] });

export function newSection(type: SectionType): Section {
  return { ...newBody(type), style: { ...DEFAULT_SECTION_STYLE } } as Section;
}

/** A new element for a column (headings start as sub-headings there). */
export function newElement(type: ElementType): Element {
  const body = newBody(type) as Element;
  return body.type === "heading" ? { ...body, level: 3 } : body;
}

function newBody(type: SectionType): SectionBody {
  const key = newKey();
  switch (type) {
    case "heading":
      return { key, type, level: 2, textKa: "", textEn: "", textRu: "" };
    case "text":
      return { key, type, docKa: null, docEn: null, docRu: null };
    case "image":
      return { key, type, image: null, captionKa: "", captionEn: "", captionRu: "" };
    case "banner":
      return { key, type, image: null, titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", buttonLabelKa: "", buttonLabelEn: "", buttonLabelRu: "", buttonHref: "" };
    case "gallery":
      return { key, type, images: [] };
    case "textImage":
      return { key, type, image: null, imageSide: "right", titleKa: "", titleEn: "", titleRu: "", docKa: null, docEn: null, docRu: null };
    case "cards":
      return { key, type, titleKa: "", titleEn: "", titleRu: "", items: [blankCard()] };
    case "button":
      return { key, type, items: [blankButton()] };
    case "list":
      return { key, type, ordered: false, items: [blankListItem()] };
    case "quote":
      return { key, type, textKa: "", textEn: "", textRu: "", sourceKa: "", sourceEn: "", sourceRu: "" };
    case "divider":
      return { key, type, variant: "line", size: "medium" };
    case "video":
      return { key, type, url: "", captionKa: "", captionEn: "", captionRu: "" };
    case "embed":
      return { key, type, url: "", titleKa: "", titleEn: "", titleRu: "", height: "medium" };
    case "columns":
      return { key, type, columns: [blankColumn(), blankColumn()] };
  }
}

const s = (v: string | null | undefined) => v ?? "";

export function fromBlock(b: AdminBlock): Section {
  return { ...bodyFromBlock(b), style: cleanSectionStyle(b.style) } as Section;
}

function bodyFromBlock(b: AdminBlock | AdminElement): SectionBody {
  const key = newKey();
  switch (b.type) {
    case "heading":
      return { key, type: "heading", level: b.level, textKa: b.textKa, textEn: s(b.textEn), textRu: s(b.textRu) };
    case "text":
      // Documents load into the editor exactly as saved.
      return { key, type: "text", docKa: b.docKa, docEn: b.docEn ?? null, docRu: b.docRu ?? null };
    case "image":
      return { key, type: "image", image: b.image, captionKa: s(b.captionKa), captionEn: s(b.captionEn), captionRu: s(b.captionRu) };
    case "banner":
      return {
        key,
        type: "banner",
        image: b.image,
        titleKa: b.titleKa,
        titleEn: s(b.titleEn),
        titleRu: s(b.titleRu),
        textKa: s(b.textKa),
        textEn: s(b.textEn),
        textRu: s(b.textRu),
        buttonLabelKa: s(b.buttonLabelKa),
        buttonLabelEn: s(b.buttonLabelEn),
        buttonLabelRu: s(b.buttonLabelRu),
        buttonHref: s(b.buttonHref),
      };
    case "gallery":
      return { key, type: "gallery", images: b.images };
    case "textImage":
      return {
        key,
        type: "textImage",
        image: b.image,
        imageSide: b.imageSide,
        titleKa: s(b.titleKa),
        titleEn: s(b.titleEn),
        titleRu: s(b.titleRu),
        docKa: b.docKa,
        docEn: b.docEn ?? null,
        docRu: b.docRu ?? null,
      };
    case "cards":
      return {
        key,
        type: "cards",
        titleKa: s(b.titleKa),
        titleEn: s(b.titleEn),
        titleRu: s(b.titleRu),
        items: b.items.map((i) => ({ key: newKey("card"), titleKa: i.titleKa, titleEn: s(i.titleEn), titleRu: s(i.titleRu), textKa: s(i.textKa), textEn: s(i.textEn), textRu: s(i.textRu), image: i.image })),
      };
    case "button":
      return {
        key,
        type: "button",
        items: b.items.map((i) => ({ key: newKey("btn"), labelKa: i.labelKa, labelEn: s(i.labelEn), labelRu: s(i.labelRu), href: i.href, look: i.look ?? "primary", newTab: i.newTab === true })),
      };
    case "list":
      return { key, type: "list", ordered: b.ordered, items: b.items.map((i) => ({ key: newKey("li"), textKa: i.textKa, textEn: s(i.textEn), textRu: s(i.textRu) })) };
    case "quote":
      return { key, type: "quote", textKa: b.textKa, textEn: s(b.textEn), textRu: s(b.textRu), sourceKa: s(b.sourceKa), sourceEn: s(b.sourceEn), sourceRu: s(b.sourceRu) };
    case "divider":
      return { key, type: "divider", variant: b.variant, size: b.size };
    case "video":
      return { key, type: "video", url: b.url, captionKa: s(b.captionKa), captionEn: s(b.captionEn), captionRu: s(b.captionRu) };
    case "embed":
      return { key, type: "embed", url: b.url, titleKa: b.titleKa, titleEn: s(b.titleEn), titleRu: s(b.titleRu), height: b.height };
    case "columns":
      return { key, type: "columns", columns: b.columns.map((c) => ({ key: newKey("col"), items: c.items.map((e) => bodyFromBlock(e) as Element) })) };
    default:
      throw new Error(`The editor can't edit "${b.type}" sections yet.`);
  }
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);
const EMPTY_DOC: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };
const docOrNull = (d: RichTextDoc | null) => (d && !isEmptyDoc(d) ? d : null);

/** The save body for one section: input fields and style only, no previews. */
export function toBlockInput(b: Section): BlockInput {
  return { ...bodyInput(b), style: b.style } as BlockInput;
}

function bodyInput(b: SectionBody): BlockInput {
  switch (b.type) {
    case "heading":
      return { type: "heading", level: b.level, textKa: b.textKa.trim(), textEn: orNull(b.textEn), textRu: orNull(b.textRu) };
    case "text":
      return { type: "text", docKa: b.docKa ?? EMPTY_DOC, docEn: docOrNull(b.docEn), docRu: docOrNull(b.docRu) };
    case "image":
      return { type: "image", mediaId: b.image?.id ?? "", captionKa: orNull(b.captionKa), captionEn: orNull(b.captionEn), captionRu: orNull(b.captionRu) };
    case "banner":
      return {
        type: "banner",
        mediaId: b.image?.id ?? "",
        titleKa: b.titleKa.trim(),
        titleEn: orNull(b.titleEn),
        titleRu: orNull(b.titleRu),
        textKa: orNull(b.textKa),
        textEn: orNull(b.textEn),
        textRu: orNull(b.textRu),
        buttonLabelKa: orNull(b.buttonLabelKa),
        buttonLabelEn: orNull(b.buttonLabelEn),
        buttonLabelRu: orNull(b.buttonLabelRu),
        buttonHref: orNull(b.buttonHref),
      };
    case "gallery":
      return { type: "gallery", mediaIds: b.images.map((i) => i.id) };
    case "textImage":
      return {
        type: "textImage",
        mediaId: b.image?.id ?? "",
        imageSide: b.imageSide,
        titleKa: orNull(b.titleKa),
        titleEn: orNull(b.titleEn),
        titleRu: orNull(b.titleRu),
        docKa: b.docKa ?? EMPTY_DOC,
        docEn: docOrNull(b.docEn),
        docRu: docOrNull(b.docRu),
      };
    case "cards":
      return {
        type: "cards",
        titleKa: orNull(b.titleKa),
        titleEn: orNull(b.titleEn),
        titleRu: orNull(b.titleRu),
        // Card textKa is a string on the server ("" when empty), not null.
        items: b.items.map((i) => ({ titleKa: i.titleKa.trim(), titleEn: orNull(i.titleEn), titleRu: orNull(i.titleRu), textKa: i.textKa.trim(), textEn: orNull(i.textEn), textRu: orNull(i.textRu), mediaId: i.image?.id ?? null })),
      };
    case "button":
      return { type: "button", items: b.items.map((i) => ({ labelKa: i.labelKa.trim(), labelEn: orNull(i.labelEn), labelRu: orNull(i.labelRu), href: i.href.trim(), look: i.look, newTab: i.newTab })) };
    case "list":
      return { type: "list", ordered: b.ordered, items: b.items.map((i) => ({ textKa: i.textKa.trim(), textEn: orNull(i.textEn), textRu: orNull(i.textRu) })) };
    case "quote":
      return { type: "quote", textKa: b.textKa.trim(), textEn: orNull(b.textEn), textRu: orNull(b.textRu), sourceKa: orNull(b.sourceKa), sourceEn: orNull(b.sourceEn), sourceRu: orNull(b.sourceRu) };
    case "divider":
      return { type: "divider", variant: b.variant, size: b.size };
    case "video":
      return { type: "video", url: b.url.trim(), captionKa: orNull(b.captionKa), captionEn: orNull(b.captionEn), captionRu: orNull(b.captionRu) };
    case "embed":
      // extractIframeSrc again: typed (not pasted) embed code is only complete once the whole tag is in.
      return { type: "embed", url: extractIframeSrc(b.url), titleKa: b.titleKa.trim(), titleEn: orNull(b.titleEn), titleRu: orNull(b.titleRu), height: b.height };
    case "columns":
      return { type: "columns", columns: b.columns.map((c) => ({ items: c.items.map((e) => bodyInput(e) as ElementInput) })) };
  }
}

const MAP_LINK = /^https:\/\/www\.google\.com\/maps\/embed/i;

/** Browser-side checks with the same keys the server uses (`blocks.N.field`). The server checks again. */
export function validateSection(b: Section, i: number, e: Record<string, string>) {
  validateBody(b, `blocks.${i}.`, e);
}

function validateBody(b: SectionBody, prefix: string, e: Record<string, string>) {
  const k = (f: string) => `${prefix}${f}`;
  switch (b.type) {
    case "heading":
      if (!b.textKa.trim()) e[k("textKa")] = "Georgian heading text is required.";
      break;
    case "text":
      if (isEmptyDoc(b.docKa)) e[k("docKa")] = "Georgian text is required.";
      break;
    case "image":
      if (!b.image) e[k("mediaId")] = "Choose or upload an image.";
      break;
    case "banner": {
      if (!b.image) e[k("mediaId")] = "Choose or upload a photo.";
      if (!b.titleKa.trim()) e[k("titleKa")] = "Georgian title is required.";
      const hasLabel = !!(b.buttonLabelKa.trim() || b.buttonLabelEn.trim() || b.buttonLabelRu.trim());
      const hasHref = !!b.buttonHref.trim();
      if (hasLabel !== hasHref || (hasHref && !b.buttonLabelKa.trim())) e[k("buttonHref")] = "Give the button a Georgian label and a link, or leave both empty.";
      else if (hasHref && !isSafeHref(b.buttonHref.trim())) e[k("buttonHref")] = "Use a link starting with https://, http://, mailto:, tel: or a site path like /contact.";
      break;
    }
    case "gallery":
      if (b.images.length < 2) e[k("mediaIds")] = "Choose at least 2 photos.";
      else if (b.images.length > 30) e[k("mediaIds")] = "At most 30 photos.";
      break;
    case "textImage":
      if (!b.image) e[k("mediaId")] = "Choose or upload a photo.";
      if (isEmptyDoc(b.docKa)) e[k("docKa")] = "Georgian text is required.";
      break;
    case "cards":
      if (b.items.length < 1) e[k("items")] = "Add at least one card.";
      else if (b.items.length > 12) e[k("items")] = "At most 12 cards.";
      b.items.forEach((item, j) => {
        if (!item.titleKa.trim()) e[k(`items.${j}.titleKa`)] = `Card ${j + 1}: Georgian title is required.`;
      });
      break;
    case "button":
      if (b.items.length < 1) e[k("items")] = "Add at least one button.";
      else if (b.items.length > 3) e[k("items")] = "At most 3 buttons.";
      b.items.forEach((item, j) => {
        if (!item.labelKa.trim()) e[k(`items.${j}.labelKa`)] = `Button ${j + 1}: Georgian label is required.`;
        if (!item.href.trim()) e[k(`items.${j}.href`)] = `Button ${j + 1}: add a link.`;
        else if (!isSafeHref(item.href.trim())) e[k(`items.${j}.href`)] = `Button ${j + 1}: use a link starting with https://, mailto:, tel: or a site path like /contact.`;
      });
      break;
    case "list":
      if (b.items.length < 1) e[k("items")] = "Add at least one point.";
      else if (b.items.length > 30) e[k("items")] = "At most 30 points.";
      b.items.forEach((item, j) => {
        if (!item.textKa.trim()) e[k(`items.${j}.textKa`)] = `Point ${j + 1}: Georgian text is required.`;
      });
      break;
    case "quote":
      if (!b.textKa.trim()) e[k("textKa")] = "Georgian quote text is required.";
      break;
    case "divider":
      break;
    case "video":
      if (!parseVideoUrl(b.url)) e[k("url")] = "Paste a link to one YouTube or Vimeo video, e.g. https://www.youtube.com/watch?v=…";
      break;
    case "embed":
      if (!MAP_LINK.test(extractIframeSrc(b.url)) && !parseVideoUrl(extractIframeSrc(b.url))) e[k("url")] = "Paste the map's embed code from Google Maps (Share → Embed a map).";
      if (!b.titleKa.trim()) e[k("titleKa")] = "A Georgian title is required (screen readers announce it).";
      break;
    case "columns":
      if (b.columns.length < 2 || b.columns.length > 3) e[k("columns")] = "Use 2 or 3 columns.";
      b.columns.forEach((column, c) => {
        if (column.items.length > 8) e[k(`columns.${c}.items`)] = `Column ${c + 1}: at most 8 items.`;
        column.items.forEach((item, j) => validateBody(item, `${prefix}columns.${c}.items.${j}.`, e));
      });
      break;
  }
}

/** What to pick photos for: a section's main photo, its gallery, one card's photo, or a photo inside columns. */
export type PickTarget = { key: string; kind: "image" | "gallery" | "card" | "element"; cardKey?: string; elementKey?: string };

function findImageElement(section: Section, elementKey: string | undefined): ImageBody | undefined {
  if (section.type !== "columns") return undefined;
  for (const column of section.columns) {
    const found = column.items.find((e) => e.key === elementKey);
    if (found?.type === "image") return found;
  }
  return undefined;
}

/** The photos the picker starts with for a target. */
export function pickerInitial(section: Section, target: PickTarget): ApiImage[] {
  if (target.kind === "gallery") return section.type === "gallery" ? section.images : [];
  if (target.kind === "card") {
    const card = section.type === "cards" ? section.items.find((c) => c.key === target.cardKey) : undefined;
    return card?.image ? [card.image] : [];
  }
  if (target.kind === "element") {
    const element = findImageElement(section, target.elementKey);
    return element?.image ? [element.image] : [];
  }
  return "image" in section && section.image ? [section.image] : [];
}

/** The change to a section once photos were picked for a target; null when there is nothing to change. */
export function applyPicked(section: Section, target: PickTarget, images: ApiImage[]): Partial<Section> | null {
  if (target.kind === "gallery") return { images } as Partial<Section>;
  if (target.kind === "card" && section.type === "cards") {
    return { items: section.items.map((c) => (c.key === target.cardKey ? { ...c, image: images[0] ?? null } : c)) } as Partial<Section>;
  }
  if (target.kind === "element" && section.type === "columns") {
    const image = images[0];
    if (!image) return null;
    return {
      columns: section.columns.map((column) => ({
        ...column,
        items: column.items.map((e) => (e.key === target.elementKey && e.type === "image" ? { ...e, image } : e)),
      })),
    } as Partial<Section>;
  }
  return images[0] ? ({ image: images[0] } as Partial<Section>) : null;
}

type EditorProps<T extends Section> = {
  section: T;
  update: (patch: Partial<T>) => void;
  pick: (target: PickTarget) => void;
  errorFor: (field: string) => string | undefined;
};

function PhotoSlot({ image, onPick, onClear, label, error, wide }: { image: ApiImage | null; onPick: () => void; onClear?: () => void; label: string; error?: string; wide?: boolean }) {
  return (
    <div className="sm:col-span-2">
      <p className="text-[0.82rem] font-medium text-ink-soft">{label}</p>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <div className={`relative overflow-hidden border border-line bg-paper-2 ${wide ? "aspect-[21/9] w-72" : "aspect-[4/3] w-56"}`}>
          {image ? <Img src={image.src} alt="" sizes="288px" /> : <span className="grid h-full place-items-center text-[0.8rem] text-muted">No photo</span>}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onPick}>
            <ImagePlus aria-hidden className="size-4" /> {image ? "Change photo" : "Choose or upload photo"}
          </Button>
          {image && onClear && (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              Remove photo
            </Button>
          )}
        </div>
      </div>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
      {children}
    </p>
  );
}

/** The header of one repeated item (card, button, point, column element): its name and move/remove tools. */
function ItemBar({ name, index, count, min, onMove, onRemove }: { name: string; index: number; count: number; min: number; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <p className="t-meta text-muted">{name.charAt(0).toUpperCase() + name.slice(1)}</p>
      <div className="flex">
        <IconButton label={`Move ${name} earlier`} icon={ArrowUp} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton label={`Move ${name} later`} icon={ArrowDown} disabled={index === count - 1} onClick={() => onMove(1)} />
        <IconButton label={`Remove ${name}`} icon={Trash2} tone="danger" disabled={count <= min} onClick={onRemove} />
      </div>
    </div>
  );
}

/**
 * The form fields for one section. A plain function (no hooks), so the page form can call it and
 * then show any error messages that no field displayed.
 */
export function sectionFields({ section, update, pick, errorFor }: EditorProps<Section>): ReactNode {
  switch (section.type) {
    case "heading": {
      const b = section;
      return (
        <>
          <Field label="Size">
            {(a) => (
              <Select {...a} value={b.level} onChange={(e) => update({ level: Number(e.target.value) as 2 | 3 })}>
                <option value={2}>Section heading (H2)</option>
                <option value={3}>Sub-heading (H3)</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <BiField label="Heading" required maxLength={150} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
        </>
      );
    }
    case "text": {
      const b = section;
      return (
        <BiRichField label="Text" required ka={b.docKa} en={b.docEn} ru={b.docRu} onKa={(d) => update({ docKa: d })} onEn={(d) => update({ docEn: d })} onRu={(d) => update({ docRu: d })} errorKa={errorFor("docKa")} errorEn={errorFor("docEn")} errorRu={errorFor("docRu")} />
      );
    }
    case "image": {
      const b = section;
      return (
        <>
          <PhotoSlot label="Photo *" image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <BiField label="Caption" maxLength={200} ka={b.captionKa} en={b.captionEn} ru={b.captionRu} onKa={(v) => update({ captionKa: v })} onEn={(v) => update({ captionEn: v })} onRu={(v) => update({ captionRu: v })} errorKa={errorFor("captionKa")} errorEn={errorFor("captionEn")} errorRu={errorFor("captionRu")} />
        </>
      );
    }
    case "banner": {
      const b = section;
      return (
        <>
          <PhotoSlot label="Background photo *" wide image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <BiField label="Title" required maxLength={120} ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <BiField label="Short text" multiline rows={3} maxLength={300} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
          <BiField label="Button label" maxLength={40} hint="Optional" ka={b.buttonLabelKa} en={b.buttonLabelEn} ru={b.buttonLabelRu} onKa={(v) => update({ buttonLabelKa: v })} onEn={(v) => update({ buttonLabelEn: v })} onRu={(v) => update({ buttonLabelRu: v })} errorKa={errorFor("buttonLabelKa")} errorEn={errorFor("buttonLabelEn")} errorRu={errorFor("buttonLabelRu")} />
          <div className="sm:col-span-2">
            <Field label="Button link" error={errorFor("buttonHref")} hint="A site page like /contact, or a full address like https://… (needs a button label)">
              {(a) => <Input {...a} value={b.buttonHref} placeholder="/contact" onChange={(e) => update({ buttonHref: e.target.value })} />}
            </Field>
          </div>
        </>
      );
    }
    case "gallery": {
      const b = section;
      return (
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.82rem] font-medium text-ink-soft">Photos · {b.images.length} (2–30)</p>
            <Button type="button" variant="outline" size="sm" onClick={() => pick({ key: b.key, kind: "gallery" })}>
              <Plus aria-hidden className="size-4" /> Select or upload photos
            </Button>
          </div>
          {b.images.length === 0 ? (
            <p className="mt-2 border border-dashed border-line-strong px-4 py-6 text-center text-[0.85rem] text-muted">No photos yet.</p>
          ) : (
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {b.images.map((img, i) => (
                <li key={img.id} className="relative aspect-square overflow-hidden">
                  <Img src={img.src} alt={`Photo ${i + 1}`} sizes="120px" />
                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 text-white">
                    <button type="button" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => update({ images: move(b.images, i, -1) })} className="grid size-7 place-items-center rounded disabled:opacity-30">
                      <ArrowUp aria-hidden className="size-3.5 -rotate-90" />
                    </button>
                    <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => update({ images: b.images.filter((_, j) => j !== i) })} className="grid size-7 place-items-center rounded">
                      <X aria-hidden className="size-3.5" />
                    </button>
                    <button type="button" aria-label={`Move photo ${i + 1} later`} disabled={i === b.images.length - 1} onClick={() => update({ images: move(b.images, i, 1) })} className="grid size-7 place-items-center rounded disabled:opacity-30">
                      <ArrowDown aria-hidden className="size-3.5 -rotate-90" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {errorFor("mediaIds") && <FieldError>{errorFor("mediaIds")}</FieldError>}
        </div>
      );
    }
    case "textImage": {
      const b = section;
      return (
        <>
          <PhotoSlot label="Photo *" image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <Field label="Photo side">
            {(a) => (
              <Select {...a} value={b.imageSide} onChange={(e) => update({ imageSide: e.target.value as "left" | "right" })}>
                <option value="right">Photo on the right</option>
                <option value="left">Photo on the left</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <BiField label="Title" maxLength={120} hint="Optional" ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <BiRichField label="Text" required ka={b.docKa} en={b.docEn} ru={b.docRu} onKa={(d) => update({ docKa: d })} onEn={(d) => update({ docEn: d })} onRu={(d) => update({ docRu: d })} errorKa={errorFor("docKa")} errorEn={errorFor("docEn")} errorRu={errorFor("docRu")} />
        </>
      );
    }
    case "cards": {
      const b = section;
      const setItem = (key: string, patch: Partial<CardItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label="Section title" maxLength={120} hint="Optional" ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <div className="space-y-3 sm:col-span-2">
            {b.items.map((item, j) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar name={`card ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <BiField label="Card title" required maxLength={80} ka={item.titleKa} en={item.titleEn} ru={item.titleRu} onKa={(v) => setItem(item.key, { titleKa: v })} onEn={(v) => setItem(item.key, { titleEn: v })} onRu={(v) => setItem(item.key, { titleRu: v })} errorKa={errorFor(`items.${j}.titleKa`)} errorEn={errorFor(`items.${j}.titleEn`)} errorRu={errorFor(`items.${j}.titleRu`)} />
                  <BiField label="Card text" multiline rows={3} maxLength={300} ka={item.textKa} en={item.textEn} ru={item.textRu} onKa={(v) => setItem(item.key, { textKa: v })} onEn={(v) => setItem(item.key, { textEn: v })} onRu={(v) => setItem(item.key, { textRu: v })} errorKa={errorFor(`items.${j}.textKa`)} errorEn={errorFor(`items.${j}.textEn`)} errorRu={errorFor(`items.${j}.textRu`)} />
                  <PhotoSlot
                    label="Photo (optional)"
                    image={item.image}
                    onPick={() => pick({ key: b.key, kind: "card", cardKey: item.key })}
                    onClear={() => setItem(item.key, { image: null })}
                    error={errorFor(`items.${j}.mediaId`)}
                  />
                </div>
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" disabled={b.items.length >= 12} onClick={() => update({ items: [...b.items, blankCard()] })}>
              <Plus aria-hidden className="size-4" /> Add card ({b.items.length}/12)
            </Button>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "button": {
      const b = section;
      const setItem = (key: string, patch: Partial<ButtonItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <div className="space-y-3 sm:col-span-2">
          {b.items.map((item, j) => (
            <div key={item.key} className="border border-line p-3">
              <ItemBar name={`button ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <BiField label="Label" required maxLength={40} ka={item.labelKa} en={item.labelEn} ru={item.labelRu} onKa={(v) => setItem(item.key, { labelKa: v })} onEn={(v) => setItem(item.key, { labelEn: v })} onRu={(v) => setItem(item.key, { labelRu: v })} errorKa={errorFor(`items.${j}.labelKa`)} errorEn={errorFor(`items.${j}.labelEn`)} errorRu={errorFor(`items.${j}.labelRu`)} />
                <div className="sm:col-span-2">
                  <Field label="Link" required error={errorFor(`items.${j}.href`)} hint="A site page like /contact, a phone number like tel:+995…, or a full address like https://…">
                    {(a) => <Input {...a} value={item.href} placeholder="/contact" onChange={(e) => setItem(item.key, { href: e.target.value })} />}
                  </Field>
                </div>
                <Field label="Look">
                  {(a) => (
                    <Select {...a} value={item.look} onChange={(e) => setItem(item.key, { look: e.target.value as ButtonLook })}>
                      <option value="primary">Filled button</option>
                      <option value="secondary">Outlined button</option>
                      <option value="link">Text link</option>
                    </Select>
                  )}
                </Field>
                <div className="self-end pb-2">
                  <Toggle label="Open in a new tab" checked={item.newTab} onChange={(v) => setItem(item.key, { newTab: v })} />
                </div>
              </div>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" disabled={b.items.length >= 3} onClick={() => update({ items: [...b.items, blankButton()] })}>
            <Plus aria-hidden className="size-4" /> Add button ({b.items.length}/3)
          </Button>
          {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
        </div>
      );
    }
    case "list": {
      const b = section;
      const setItem = (key: string, patch: Partial<ListItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <Field label="Style">
            {(a) => (
              <Select {...a} value={b.ordered ? "numbered" : "bulleted"} onChange={(e) => update({ ordered: e.target.value === "numbered" })}>
                <option value="bulleted">Bulleted (•)</option>
                <option value="numbered">Numbered (1, 2, 3)</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <div className="space-y-3 sm:col-span-2">
            {b.items.map((item, j) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar name={`point ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <BiField label="Text" required maxLength={300} ka={item.textKa} en={item.textEn} ru={item.textRu} onKa={(v) => setItem(item.key, { textKa: v })} onEn={(v) => setItem(item.key, { textEn: v })} onRu={(v) => setItem(item.key, { textRu: v })} errorKa={errorFor(`items.${j}.textKa`)} errorEn={errorFor(`items.${j}.textEn`)} errorRu={errorFor(`items.${j}.textRu`)} />
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" disabled={b.items.length >= 30} onClick={() => update({ items: [...b.items, blankListItem()] })}>
              <Plus aria-hidden className="size-4" /> Add point ({b.items.length}/30)
            </Button>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "quote": {
      const b = section;
      return (
        <>
          <BiField label="Quote" required multiline rows={3} maxLength={500} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
          <BiField label="Who said it" hint="Optional" maxLength={120} ka={b.sourceKa} en={b.sourceEn} ru={b.sourceRu} onKa={(v) => update({ sourceKa: v })} onEn={(v) => update({ sourceEn: v })} onRu={(v) => update({ sourceRu: v })} errorKa={errorFor("sourceKa")} errorEn={errorFor("sourceEn")} errorRu={errorFor("sourceRu")} />
        </>
      );
    }
    case "divider": {
      const b = section;
      return (
        <>
          <Field label="Kind">
            {(a) => (
              <Select {...a} value={b.variant} onChange={(e) => update({ variant: e.target.value as DividerVariant })}>
                <option value="line">A thin line</option>
                <option value="space">Empty space</option>
              </Select>
            )}
          </Field>
          <Field label="Size">
            {(a) => (
              <Select {...a} value={b.size} onChange={(e) => update({ size: e.target.value as Size3 })}>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </Select>
            )}
          </Field>
        </>
      );
    }
    case "video": {
      const b = section;
      return (
        <>
          <div className="sm:col-span-2">
            <Field label="Video link" required error={errorFor("url")} hint="Copy the address of the video on YouTube or Vimeo and paste it here.">
              {(a) => <Input {...a} value={b.url} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => update({ url: e.target.value })} />}
            </Field>
          </div>
          <BiField label="Caption" hint="Optional" maxLength={200} ka={b.captionKa} en={b.captionEn} ru={b.captionRu} onKa={(v) => update({ captionKa: v })} onEn={(v) => update({ captionEn: v })} onRu={(v) => update({ captionRu: v })} errorKa={errorFor("captionKa")} errorEn={errorFor("captionEn")} errorRu={errorFor("captionRu")} />
        </>
      );
    }
    case "embed": {
      const b = section;
      return (
        <>
          <div className="sm:col-span-2">
            <Field label="Map" required error={errorFor("url")} hint="In Google Maps: Share → Embed a map → Copy HTML, then paste it here. Only the map address is kept.">
              {(a) => <Input {...a} value={b.url} placeholder="https://www.google.com/maps/embed?pb=…" onChange={(e) => update({ url: extractIframeSrc(e.target.value) })} />}
            </Field>
          </div>
          <BiField label="Title" required maxLength={120} hint="Names the map for screen readers, e.g. “Our office”." ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <Field label="Height">
            {(a) => (
              <Select {...a} value={b.height} onChange={(e) => update({ height: e.target.value as Size3 })}>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </Select>
            )}
          </Field>
        </>
      );
    }
    case "columns":
      return columnsFields({ section, update, pick, errorFor });
  }
}

/** The columns form: the number of columns, then each column's stack of elements. A plain function. */
function columnsFields({ section: b, update, pick, errorFor }: EditorProps<Extract<Section, { type: "columns" }>>): ReactNode {
  const setColumns = (columns: Column[]) => update({ columns });
  const setCount = (count: number) => {
    if (count === b.columns.length) return;
    if (count > b.columns.length) return setColumns([...b.columns, blankColumn()]);
    // Fewer columns: the last column's items move to the end of the one before it.
    const kept = b.columns.slice(0, count);
    const moved = b.columns.slice(count).flatMap((c) => c.items);
    setColumns(kept.map((c, i) => (i === count - 1 ? { ...c, items: [...c.items, ...moved] } : c)));
  };
  const setItems = (c: number, items: Element[]) => setColumns(b.columns.map((col, i) => (i === c ? { ...col, items } : col)));
  return (
    <>
      <Field label="Columns" error={errorFor("columns")}>
        {(a) => (
          <Select {...a} value={b.columns.length} onChange={(e) => setCount(Number(e.target.value))}>
            <option value={2}>2 columns</option>
            <option value={3}>3 columns</option>
          </Select>
        )}
      </Field>
      <div className="max-sm:hidden" />
      {b.columns.map((column, c) => (
        <fieldset key={column.key} className="space-y-3 border border-line-strong p-3 sm:col-span-2">
          <legend className="px-1 text-[0.85rem] font-semibold">Column {c + 1}</legend>
          {column.items.length === 0 && <p className="text-[0.85rem] text-muted">Empty. Add a heading, text, image, buttons or a list.</p>}
          {column.items.map((element, j) => {
            const prefix = `columns.${c}.items.${j}.`;
            const name = `${ELEMENT_TYPES.find((t) => t.type === element.type)?.label.toLowerCase() ?? element.type} ${j + 1} in column ${c + 1}`;
            const asSection = { ...element, style: DEFAULT_SECTION_STYLE } as Section;
            return (
              <div key={element.key} className="border border-line p-3">
                <ItemBar name={name} index={j} count={column.items.length} min={0} onMove={(dir) => setItems(c, move(column.items, j, dir))} onRemove={() => setItems(c, column.items.filter((x) => x.key !== element.key))} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {sectionFields({
                    section: asSection,
                    update: (patch) => setItems(c, column.items.map((x) => (x.key === element.key ? ({ ...x, ...patch, key: x.key, type: x.type } as Element) : x))),
                    pick: () => pick({ key: b.key, kind: "element", elementKey: element.key }),
                    errorFor: (field) => errorFor(prefix + field),
                  })}
                </div>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            {ELEMENT_TYPES.map((t) => (
              <Button key={t.type} type="button" variant="ghost" size="sm" disabled={column.items.length >= 8} onClick={() => setItems(c, [...column.items, newElement(t.type)])}>
                <t.icon aria-hidden className="size-4" /> {t.label}
              </Button>
            ))}
          </div>
          {errorFor(`columns.${c}.items`) && <FieldError>{errorFor(`columns.${c}.items`)}</FieldError>}
        </fieldset>
      ))}
    </>
  );
}

function move<T>(arr: T[], i: number, dir: -1 | 1) {
  const next = [...arr];
  [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
  return next;
}
