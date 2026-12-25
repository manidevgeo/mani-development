"use client";

// The sections a page is built from (API_CONTRACTS §8.1): editor state, conversion to and from the
// API, browser-side checks, and one small form per section type.
import {
  ArrowDown,
  ArrowUp,
  BookOpenText,
  BriefcaseBusiness,
  ChartNoAxesColumn,
  Columns2,
  Columns3,
  GripVertical,
  LayoutTemplate,
  GalleryHorizontal,
  Heading,
  Image as ImageIcon,
  ImagePlus,
  Images,
  LayoutGrid,
  LayoutPanelLeft,
  List,
  ListChecks,
  MapPin,
  MessageCircleQuestion,
  MessageSquareQuote,
  Mail,
  Milestone,
  Minus,
  MousePointerClick,
  Pilcrow,
  Plus,
  Quote,
  RectangleHorizontal,
  Star,
  Trash2,
  UsersRound,
  Video,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { BiField } from "@/components/admin/BiField";
import { ContactSettingsValue } from "@/components/admin/ContactSettingsValue";
import { IconButton } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Toggle } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { BiRichField } from "@/components/admin/RichTextEditor";
import type { AdminBlock, AdminElement, ApiImage, BlockInput, ButtonLook, DividerVariant, ElementInput, FeatureLook, PointsLayout, PointsLook, RichTextDoc, Size3, StepsMarker } from "@/lib/api";
import { builtInImage } from "@/lib/builtin-images";
import { ICON_GROUPS } from "@/lib/icons";
import { CONTACT_CARDS_MAX, CONTACT_CARD_SOURCES, DEFAULT_CARD_SOURCES, areDefaultCards, defaultCardIcon, type ContactCardIcon, type ContactCardSource } from "@/lib/contact-cards";
import { HERO_BUILT_IN_KEYS, HERO_PHOTOS_MAX, HERO_TAGLINE, builtInHeroImage, heroKeyOf, isHeroKey } from "@/lib/hero-photos";
import { extractIframeSrc, parseVideoUrl } from "@/lib/embeds";
import { REQUEST_HREF } from "@/lib/request";
import { isEmptyDoc, isSafeHref } from "@/lib/richtext";
import { elementsByIndex, elementsByKey } from "@/lib/section-elements";
import { DEFAULT_SECTION_STYLE, cleanSectionStyle, patchElement, type SectionStyle } from "@/lib/style";
import { useT } from "@/components/admin/i18n";
import { msg, type Translate } from "@/i18n/admin";

export type CardItem = { key: string; titleKa: string; titleEn: string; titleRu: string; textKa: string; textEn: string; textRu: string; image: ApiImage | null };
export type ButtonItem = { key: string; labelKa: string; labelEn: string; labelRu: string; href: string; look: ButtonLook; newTab: boolean };
export type ListItem = { key: string; textKa: string; textEn: string; textRu: string };
export type PointItem = { key: string; titleKa: string; titleEn: string; titleRu: string; bodyKa: string; bodyEn: string; bodyRu: string; extraKa: string; extraEn: string; extraRu: string };
export type StatItem = { key: string; valueKa: string; valueEn: string; valueRu: string; labelKa: string; labelEn: string; labelRu: string; noteKa: string; noteEn: string; noteRu: string };
export type StepItem = { key: string; labelKa: string; labelEn: string; labelRu: string; titleKa: string; titleEn: string; titleRu: string; bodyKa: string; bodyEn: string; bodyRu: string };
export type FaqItem = { key: string; qKa: string; qEn: string; qRu: string; aKa: string; aEn: string; aRu: string };
/** A point of a teaser story (Home's About part): a title and a short text. */
export type TeaserPoint = { key: string; titleKa: string; titleEn: string; titleRu: string; bodyKa: string; bodyEn: string; bodyRu: string };
/** A figure of a teaser story: a number and what it counts. */
export type TeaserStat = { key: string; valueKa: string; valueEn: string; valueRu: string; labelKa: string; labelEn: string; labelRu: string };
/** One card of the Contact page: a detail from Settings, or the admin's own text. */
export type ContactCardItem = { key: string; source: ContactCardSource; icon: ContactCardIcon; titleKa: string; titleEn: string; titleRu: string; textKa: string; textEn: string; textRu: string; linkHref: string };
/** One fact under the home page opening, e.g. "Founded · 2010". */
export type HeroFact = { key: string; labelKa: string; labelEn: string; labelRu: string; valueKa: string; valueEn: string; valueRu: string };

type Three<K extends string, V> = Record<`${K}Ka` | `${K}En` | `${K}Ru`, V>;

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
  | { key: string; type: "columns"; columns: Column[] }
  | {
      key: string;
      type: "feature";
      /** An uploaded photo, or else `imageKey`: one of the website's own photos (never both). */
      image: ApiImage | null;
      imageKey: string | null;
      imageSide: "left" | "right";
      imageAltKa: string;
      imageAltEn: string;
      imageAltRu: string;
      eyebrowKa: string;
      eyebrowEn: string;
      eyebrowRu: string;
      titleKa: string;
      titleEn: string;
      titleRu: string;
      docKa: RichTextDoc | null;
      docEn: RichTextDoc | null;
      docRu: RichTextDoc | null;
      quoteKa: string;
      quoteEn: string;
      quoteRu: string;
      quoteSourceKa: string;
      quoteSourceEn: string;
      quoteSourceRu: string;
      /** "teaser" adds the points, figures and link below (Home's About part). */
      look: FeatureLook;
      points: TeaserPoint[];
      stats: TeaserStat[];
      linkLabelKa: string;
      linkLabelEn: string;
      linkLabelRu: string;
      linkHref: string;
    }
  | {
      key: string;
      type: "points";
      eyebrowKa: string;
      eyebrowEn: string;
      eyebrowRu: string;
      titleKa: string;
      titleEn: string;
      titleRu: string;
      leadKa: string;
      leadEn: string;
      leadRu: string;
      noteKa: string;
      noteEn: string;
      noteRu: string;
      layout: PointsLayout;
      look: PointsLook;
      items: PointItem[];
    }
  | { key: string; type: "stats"; labelKa: string; labelEn: string; labelRu: string; items: StatItem[] }
  | { key: string; type: "steps"; eyebrowKa: string; eyebrowEn: string; eyebrowRu: string; titleKa: string; titleEn: string; titleRu: string; marker: StepsMarker; items: StepItem[] }
  | { key: string; type: "faq"; titleKa: string; titleEn: string; titleRu: string; items: FaqItem[] }
  | { key: string; type: "team"; eyebrowKa: string; eyebrowEn: string; eyebrowRu: string; titleKa: string; titleEn: string; titleRu: string }
  | { key: string; type: "servicesList" }
  | ({
      key: string;
      type: "hero";
      primaryHref: string;
      secondaryHref: string;
      facts: HeroFact[];
      /**
       * The photos behind the opening, in order (0–10): uploaded ones and the website's own ones
       * (builtInHeroImage, id `builtin:<key>`); none = the website's three.
       */
      images: ApiImage[];
    } & Three<"tagline" | "title" | "lead" | "primaryLabel" | "secondaryLabel", string>)
  | ({
      key: string;
      type: "servicesOverview";
      /** An uploaded photo, or else `imageKey`: one of the website's own photos (never both). */
      image: ApiImage | null;
      imageKey: string | null;
    } & Three<"imageAlt" | "eyebrow" | "title" | "lead" | "linkLabel", string>)
  | { key: string; type: "slider" }
  | ({ key: string; type: "featuredProjects" } & Three<"eyebrow" | "title", string>)
  | ({ key: string; type: "testimonials" } & Three<"eyebrow", string>)
  | ({ key: string; type: "reviews" } & Three<"title", string>)
  | { key: string; type: "projectsExplorer" }
  | ({ key: string; type: "contact"; cards: ContactCardItem[]; showMap: boolean; showRequest: boolean } & Three<"detailsLabel" | "formTitle", string>);

/** One section in the editor: its content plus its style. */
export type Section = SectionBody & { style: SectionStyle };

export type SectionType = Section["type"];

type SectionGroup = "Basic" | "Media" | "Layout" | "Content" | "Live";

/** The group headings in the chooser, in order. */
const GROUPS: { group: SectionGroup; label: string }[] = [
  { group: msg("Basic"), label: msg("Basic") },
  { group: msg("Media"), label: msg("Media") },
  { group: msg("Layout"), label: msg("Layout") },
  { group: msg("Content"), label: msg("Content") },
  { group: msg("Live"), label: msg("From your admin lists") },
];

/** What the "Add section" chooser offers, by group, in order. */
export const SECTION_TYPES: { type: SectionType; preset?: SectionPreset; group: SectionGroup; label: string; description: string; icon: LucideIcon }[] = [
  { type: "heading", group: msg("Basic"), label: msg("Heading"), description: msg("A section title (large or small) to structure the page."), icon: Heading },
  { type: "text", group: msg("Basic"), label: msg("Text"), description: msg("Paragraphs with bold, italic, links and bullet lists."), icon: Pilcrow },
  { type: "button", group: msg("Basic"), label: msg("Buttons"), description: msg("1–3 buttons or links in a row, e.g. “Call us” or “See projects”."), icon: MousePointerClick },
  { type: "list", group: msg("Basic"), label: msg("List"), description: msg("A bulleted or numbered list of short points."), icon: List },
  { type: "quote", group: msg("Basic"), label: msg("Quote"), description: msg("A highlighted quote with an optional author."), icon: Quote },
  { type: "divider", group: msg("Basic"), label: msg("Divider or space"), description: msg("A thin line, or empty space between sections."), icon: Minus },
  { type: "image", group: msg("Media"), label: msg("Image"), description: msg("One photo across the text column, with an optional caption."), icon: ImageIcon },
  { type: "gallery", group: msg("Media"), label: msg("Gallery"), description: msg("A grid of 2–30 photos; visitors can open each one larger."), icon: Images },
  { type: "banner", group: msg("Media"), label: msg("Banner"), description: msg("Full-width photo with a title, short text and an optional button."), icon: RectangleHorizontal },
  { type: "video", group: msg("Media"), label: msg("Video"), description: msg("A YouTube or Vimeo video, played on the page."), icon: Video },
  { type: "embed", group: msg("Media"), label: msg("Map"), description: msg("A Google map (paste the map's embed code or address)."), icon: MapPin },
  { type: "columns", preset: "free", group: msg("Layout"), label: msg("Free section"), description: msg("Stack any mix of headings, text, photos, buttons and lists, and drag each piece into place."), icon: LayoutTemplate },
  { type: "textImage", group: msg("Layout"), label: msg("Text and image"), description: msg("Text on one side, a photo on the other."), icon: Columns2 },
  { type: "cards", group: msg("Layout"), label: msg("Cards"), description: msg("1–12 dark glass cards, each with a title, short text and an optional photo."), icon: LayoutGrid },
  { type: "columns", group: msg("Layout"), label: msg("Columns"), description: msg("2 or 3 columns side by side, each with headings, text, photos, buttons or lists."), icon: Columns3 },
  { type: "feature", group: msg("Content"), label: msg("Story with photo"), description: msg("A title, longer text and an optional quote, next to a large photo."), icon: BookOpenText },
  { type: "points", group: msg("Content"), label: msg("Points"), description: msg("A heading with 1–12 short points in dark glass cards, e.g. your values."), icon: ListChecks },
  { type: "stats", group: msg("Content"), label: msg("Figures"), description: msg("1–8 key numbers in glass cards with gold figures, e.g. “15 years”."), icon: ChartNoAxesColumn },
  { type: "steps", group: msg("Content"), label: msg("Steps or timeline"), description: msg("1–12 steps in glass cards, numbered or with your own labels like years."), icon: Milestone },
  { type: "faq", group: msg("Content"), label: msg("Questions and answers"), description: msg("Common questions in a glass panel; visitors open each one to read the answer."), icon: MessageCircleQuestion },
  { type: "team", group: msg("Live"), label: msg("Team"), description: msg("The people from Team in the admin panel, as glass cards with their photos."), icon: UsersRound },
  { type: "servicesList", group: msg("Live"), label: msg("Services list"), description: msg("Every service from Services in the admin panel, with its description and list."), icon: BriefcaseBusiness },
  { type: "slider", group: msg("Live"), label: msg("Slides"), description: msg("The slides from Slides in the admin panel, shown one after another."), icon: GalleryHorizontal },
  { type: "servicesOverview", group: msg("Live"), label: msg("Services overview"), description: msg("A title and the services from Services as glass cards that open their details."), icon: LayoutPanelLeft },
  { type: "testimonials", group: msg("Live"), label: msg("Testimonials"), description: msg("The quotes from Testimonials, one at a time in a glass panel."), icon: MessageSquareQuote },
  { type: "reviews", group: msg("Live"), label: msg("Visitor reviews"), description: msg("The visitor reviews you approve, with a form to write one."), icon: Star },
  { type: "contact", group: msg("Live"), label: msg("Contact details and map"), description: msg("Cards with the phone, email, address and more, which you can add, edit and remove, the map, and a button to request a call."), icon: Mail },
];

/** Section types that aren't offered in the chooser, by name. */
const OTHER_LABELS: Partial<Record<SectionType, string>> = {
  hero: msg("Home opening"),
  // The website shows no projects any more; older pages may still have these sections.
  featuredProjects: msg("Featured projects"),
  projectsExplorer: msg("Project list"),
};

/** The home page opening: always the first section of Home, and nowhere else. */
const isFixedSection = (s: { type: SectionType }) => s.type === "hero";
export const FIXED_SECTION_NOTE = msg("The opening of the home page stays first.");

/** How many sections at the top can't move and can't have anything moved above them (0 or 1). */
export const lockedTop = (sections: { type: SectionType }[]) => (sections[0] && isFixedSection(sections[0]) ? 1 : 0);

/**
 * Where a section moved from `from` towards `to` may go so the home opening stays first: never
 * above the opening, and null when the section can't move (it is the opening, or nothing changes).
 */
export function allowedMove(sections: { type: SectionType }[], from: number, to: number): number | null {
  const top = lockedTop(sections);
  if (from < top || from >= sections.length || to < 0 || to >= sections.length) return null;
  const target = Math.max(to, top);
  return target === from ? null : target;
}

/** What can go inside a column. */
export const ELEMENT_TYPES: { type: ElementType; label: string; icon: LucideIcon }[] = [
  { type: "heading", label: msg("Heading"), icon: Heading },
  { type: "text", label: msg("Text"), icon: Pilcrow },
  { type: "image", label: msg("Photo"), icon: ImageIcon },
  { type: "button", label: msg("Buttons"), icon: MousePointerClick },
  { type: "list", label: msg("List"), icon: List },
];

export const sectionLabel = (type: SectionType) => SECTION_TYPES.find((s) => s.type === type && !s.preset)?.label ?? OTHER_LABELS[type] ?? type;

/** A ready-made start for a section type: "free" is a one-column Columns section (the Free section). */
export type SectionPreset = "free";

/** Up to this many pieces in a Free section; side-by-side columns hold up to 8 each (the API's limits). */
export const FREE_SECTION_MAX_ITEMS = 20;
const COLUMN_MAX_ITEMS = 8;
const columnLimit = (columnCount: number) => (columnCount === 1 ? FREE_SECTION_MAX_ITEMS : COLUMN_MAX_ITEMS);

/** The name of a section as the editors show it: a one-column Columns section is the Free section. */
export const sectionName = (s: { type: SectionType } & Partial<{ columns: unknown[] }>, t: Translate) =>
  s.type === "columns" && s.columns?.length === 1 ? t("Free section") : t(sectionLabel(s.type));

/** The "Add section" choices, grouped. Used by the page form and the live editor. */
export function SectionChooserList({ onChoose }: { onChoose: (type: SectionType, preset?: SectionPreset) => void }) {
  const t = useT();
  return (
    <div className="space-y-5">
      {GROUPS.map(({ group, label }) => (
        <section key={group} aria-label={t(label)}>
          <h3 className="mb-2 text-[0.85rem] font-semibold text-ink-soft">{t(label)}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {SECTION_TYPES.filter((sectionType) => sectionType.group === group).map((sectionType) => (
              <li key={sectionType.preset ?? sectionType.type}>
                <button
                  type="button"
                  onClick={() => onChoose(sectionType.type, sectionType.preset)}
                  className="flex h-full w-full items-start gap-3 border border-line p-3 text-left hover:border-ink hover:bg-paper-2 focus-visible:border-ink"
                >
                  <sectionType.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
                  <span>
                    <span className="block text-[0.9rem] font-medium">{t(sectionType.label)}</span>
                    <span className="block text-[0.8rem] text-muted">{t(sectionType.description)}</span>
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

export const blankCard = (): CardItem => ({ key: newKey("card"), titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", image: null });
const blankButton = (): ButtonItem => ({ key: newKey("btn"), labelKa: "", labelEn: "", labelRu: "", href: "", look: "primary", newTab: false });
const blankListItem = (): ListItem => ({ key: newKey("li"), textKa: "", textEn: "", textRu: "" });
const blankColumn = (): Column => ({ key: newKey("col"), items: [] });
const blankPoint = (): PointItem => ({ key: newKey("pt"), titleKa: "", titleEn: "", titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "", extraKa: "", extraEn: "", extraRu: "" });
const blankStat = (): StatItem => ({ key: newKey("stat"), valueKa: "", valueEn: "", valueRu: "", labelKa: "", labelEn: "", labelRu: "", noteKa: "", noteEn: "", noteRu: "" });
const blankStep = (): StepItem => ({ key: newKey("step"), labelKa: "", labelEn: "", labelRu: "", titleKa: "", titleEn: "", titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "" });
const blankFaq = (): FaqItem => ({ key: newKey("faq"), qKa: "", qEn: "", qRu: "", aKa: "", aEn: "", aRu: "" });
const blankTeaserPoint = (): TeaserPoint => ({ key: newKey("tp"), titleKa: "", titleEn: "", titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "" });
const blankTeaserStat = (): TeaserStat => ({ key: newKey("ts"), valueKa: "", valueEn: "", valueRu: "", labelKa: "", labelEn: "", labelRu: "" });
export { HERO_PHOTOS_MAX };

const TAGLINE_3 = { taglineKa: HERO_TAGLINE, taglineEn: HERO_TAGLINE, taglineRu: HERO_TAGLINE };
const blankContactCard = (source: ContactCardSource): ContactCardItem => ({ key: newKey("card"), source, icon: defaultCardIcon(source), titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", linkHref: "" });
const defaultCards = () => DEFAULT_CARD_SOURCES.map(blankContactCard);
const blankFact = (): HeroFact => ({ key: newKey("fact"), labelKa: "", labelEn: "", labelRu: "", valueKa: "", valueEn: "", valueRu: "" });
const blank3 = <K extends string>(name: K) => ({ [`${name}Ka`]: "", [`${name}En`]: "", [`${name}Ru`]: "" }) as Record<`${K}Ka` | `${K}En` | `${K}Ru`, string>;

export function newSection(type: SectionType, preset?: SectionPreset): Section {
  const body = newBody(type);
  // The Free section starts as one column with a heading and a paragraph to write in.
  const start = preset === "free" && body.type === "columns" ? { ...body, columns: [{ key: newKey("col"), items: [newElement("heading"), newElement("text")] }] } : body;
  return { ...start, style: { ...DEFAULT_SECTION_STYLE } } as Section;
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
    case "feature":
      return {
        key,
        type,
        image: null,
        imageKey: null,
        imageSide: "left",
        ...blank3("imageAlt"),
        ...blank3("eyebrow"),
        ...blank3("title"),
        docKa: null,
        docEn: null,
        docRu: null,
        ...blank3("quote"),
        ...blank3("quoteSource"),
        look: "story",
        points: [],
        stats: [],
        ...blank3("linkLabel"),
        linkHref: "",
      };
    case "points":
      return { key, type, ...blank3("eyebrow"), ...blank3("title"), ...blank3("lead"), ...blank3("note"), layout: "side", look: "tiles", items: [blankPoint()] };
    case "stats":
      return { key, type, ...blank3("label"), items: [blankStat()] };
    case "steps":
      return { key, type, ...blank3("eyebrow"), ...blank3("title"), marker: "number", items: [blankStep()] };
    case "faq":
      return { key, type, ...blank3("title"), items: [blankFaq()] };
    case "team":
      return { key, type, ...blank3("eyebrow"), ...blank3("title") };
    case "servicesList":
      return { key, type };
    case "hero":
      return { key, type, ...TAGLINE_3, ...blank3("title"), ...blank3("lead"), ...blank3("primaryLabel"), primaryHref: "", ...blank3("secondaryLabel"), secondaryHref: "", facts: [], images: heroImages([]) };
    case "servicesOverview":
      return { key, type, image: null, imageKey: null, ...blank3("imageAlt"), ...blank3("eyebrow"), ...blank3("title"), ...blank3("lead"), ...blank3("linkLabel") };
    case "slider":
      return { key, type };
    case "featuredProjects":
      return { key, type, ...blank3("eyebrow"), ...blank3("title") };
    case "testimonials":
      return { key, type, ...blank3("eyebrow") };
    case "reviews":
      return { key, type, ...blank3("title") };
    case "projectsExplorer":
      return { key, type };
    case "contact":
      return { key, type, ...blank3("detailsLabel"), ...blank3("formTitle"), cards: defaultCards(), showMap: true, showRequest: true };
  }
}

const s = (v: string | null | undefined) => v ?? "";

/** A saved three-language text as editor strings ("" for empty). */
function load3<K extends string>(name: K, from: Partial<Three<K, string | null>>): Three<K, string> {
  const get = (suffix: "Ka" | "En" | "Ru") => s(from[`${name}${suffix}` as keyof typeof from] as string | null | undefined);
  return { [`${name}Ka`]: get("Ka"), [`${name}En`]: get("En"), [`${name}Ru`]: get("Ru") } as Three<K, string>;
}

export function fromBlock(b: AdminBlock): Section {
  const body = bodyFromBlock(b);
  const { elements, ...style } = cleanSectionStyle(b.style);
  // Looks are kept by item key while editing, so they stay with their items (lib/section-elements.ts).
  return { ...body, style: { ...style, ...elementsByKey(body, elements) } } as Section;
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
    case "feature":
      return {
        key,
        type: "feature",
        // Only one photo at a time: an uploaded one wins over a built-in one.
        image: b.image,
        imageKey: b.image ? null : (b.imageKey ?? null),
        imageSide: b.imageSide,
        ...load3("imageAlt", b),
        ...load3("eyebrow", b),
        ...load3("title", b),
        docKa: b.docKa,
        docEn: b.docEn ?? null,
        docRu: b.docRu ?? null,
        ...load3("quote", b),
        ...load3("quoteSource", b),
        look: b.look === "teaser" ? "teaser" : "story",
        points: (b.points ?? []).map((i) => ({ key: newKey("tp"), ...load3("title", i), ...load3("body", i) })),
        stats: (b.stats ?? []).map((i) => ({ key: newKey("ts"), ...load3("value", i), ...load3("label", i) })),
        ...load3("linkLabel", b),
        linkHref: s(b.linkHref),
      };
    case "points":
      return {
        key,
        type: "points",
        ...load3("eyebrow", b),
        ...load3("title", b),
        ...load3("lead", b),
        ...load3("note", b),
        layout: b.layout,
        look: b.look,
        items: b.items.map((i) => ({ key: newKey("pt"), ...load3("title", i), ...load3("body", i), ...load3("extra", i) })),
      };
    case "stats":
      return { key, type: "stats", ...load3("label", b), items: b.items.map((i) => ({ key: newKey("stat"), ...load3("value", i), ...load3("label", i), ...load3("note", i) })) };
    case "steps":
      return {
        key,
        type: "steps",
        ...load3("eyebrow", b),
        ...load3("title", b),
        marker: b.marker,
        items: b.items.map((i) => ({ key: newKey("step"), ...load3("label", i), ...load3("title", i), ...load3("body", i) })),
      };
    case "faq":
      return { key, type: "faq", ...load3("title", b), items: b.items.map((i) => ({ key: newKey("faq"), ...load3("q", i), ...load3("a", i) })) };
    case "team":
      return { key, type: "team", ...load3("eyebrow", b), ...load3("title", b) };
    case "servicesList":
      return { key, type: "servicesList" };
    case "hero":
      return {
        key,
        type: "hero",
        // None stored: the brand's own line.
        ...([b.taglineKa, b.taglineEn, b.taglineRu].every((v) => typeof v !== "string") ? TAGLINE_3 : load3("tagline", b)),
        ...load3("title", b),
        ...load3("lead", b),
        ...load3("primaryLabel", b),
        primaryHref: s(b.primaryHref),
        ...load3("secondaryLabel", b),
        secondaryHref: s(b.secondaryHref),
        facts: (b.facts ?? []).map((i) => ({ key: newKey("fact"), ...load3("label", i), ...load3("value", i) })),
        images: heroImages(b.images),
      };
    case "servicesOverview":
      return {
        key,
        type: "servicesOverview",
        // Only one photo at a time: an uploaded one wins over a built-in one.
        image: b.image,
        imageKey: b.image ? null : (b.imageKey ?? null),
        ...load3("imageAlt", b),
        ...load3("eyebrow", b),
        ...load3("title", b),
        ...load3("lead", b),
        ...load3("linkLabel", b),
      };
    case "slider":
      return { key, type: "slider" };
    case "featuredProjects":
      return { key, type: "featuredProjects", ...load3("eyebrow", b), ...load3("title", b) };
    case "testimonials":
      return { key, type: "testimonials", ...load3("eyebrow", b) };
    case "reviews":
      return { key, type: "reviews", ...load3("title", b) };
    case "projectsExplorer":
      return { key, type: "projectsExplorer" };
    case "contact":
      return {
        key,
        type: "contact",
        ...load3("detailsLabel", b),
        ...load3("formTitle", b),
        cards: b.cards ? b.cards.map((c) => ({ key: newKey("card"), source: c.source, icon: c.icon, ...load3("title", c), ...load3("text", c), linkHref: s(c.linkHref) })) : defaultCards(),
        showMap: b.showMap !== false,
        showRequest: b.showRequest !== false,
      };
  }
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);
const EMPTY_DOC: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };
const docOrNull = (d: RichTextDoc | null) => (d && !isEmptyDoc(d) ? d : null);

/** An optional three-language text for saving: trimmed, null when empty. */
function opt3<K extends string>(name: K, from: Three<K, string>): Three<K, string | null> {
  const get = (suffix: "Ka" | "En" | "Ru") => orNull(from[`${name}${suffix}` as keyof typeof from] as string);
  return { [`${name}Ka`]: get("Ka"), [`${name}En`]: get("En"), [`${name}Ru`]: get("Ru") } as Three<K, string | null>;
}

/** A three-language text whose Georgian is required: Georgian trimmed, the others null when empty. */
function req3<K extends string>(name: K, from: Three<K, string>): Record<`${K}Ka`, string> & Record<`${K}En` | `${K}Ru`, string | null> {
  return { ...opt3(name, from), [`${name}Ka`]: (from[`${name}Ka` as keyof typeof from] as string).trim() } as Record<`${K}Ka`, string> & Record<`${K}En` | `${K}Ru`, string | null>;
}

/** The save body for one section: input fields and style only, no previews. */
export function toBlockInput(b: Section): BlockInput {
  const { elements, ...style } = b.style;
  return { ...bodyInput(b), style: { ...style, ...elementsByIndex(b, elements) } } as BlockInput;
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
    case "feature":
      return {
        type: "feature",
        imageSide: b.imageSide,
        mediaId: b.image?.id ?? null,
        imageKey: b.image ? null : b.imageKey,
        ...opt3("imageAlt", b),
        ...opt3("eyebrow", b),
        ...req3("title", b),
        docKa: b.docKa ?? EMPTY_DOC,
        docEn: docOrNull(b.docEn),
        docRu: docOrNull(b.docRu),
        ...opt3("quote", b),
        ...opt3("quoteSource", b),
        // Saved whatever the look, so switching the look back and forth loses nothing.
        look: b.look,
        points: b.points.map((i) => ({ ...req3("title", i), ...req3("body", i) })),
        stats: b.stats.map((i) => ({ ...req3("value", i), ...req3("label", i) })),
        ...opt3("linkLabel", b),
        linkHref: orNull(b.linkHref),
      };
    case "points":
      return {
        type: "points",
        ...opt3("eyebrow", b),
        ...req3("title", b),
        ...opt3("lead", b),
        ...opt3("note", b),
        layout: b.layout,
        look: b.look,
        items: b.items.map((i) => ({ ...req3("title", i), ...req3("body", i), ...opt3("extra", i) })),
      };
    case "stats":
      return { type: "stats", ...opt3("label", b), items: b.items.map((i) => ({ ...req3("value", i), ...req3("label", i), ...opt3("note", i) })) };
    case "steps":
      return {
        type: "steps",
        ...opt3("eyebrow", b),
        ...req3("title", b),
        marker: b.marker,
        items: b.items.map((i) => ({ ...opt3("label", i), ...req3("title", i), ...opt3("body", i) })),
      };
    case "faq":
      return { type: "faq", ...req3("title", b), items: b.items.map((i) => ({ ...req3("q", i), ...req3("a", i) })) };
    case "team":
      return { type: "team", ...opt3("eyebrow", b), ...req3("title", b) };
    case "servicesList":
      return { type: "servicesList" };
    case "hero":
      return {
        type: "hero",
        // Left out while it is the brand's own line; an emptied one is saved as empty (no line).
        ...([b.taglineKa, b.taglineEn, b.taglineRu].every((v) => v.trim() === HERO_TAGLINE) ? {} : { taglineKa: b.taglineKa.trim(), taglineEn: b.taglineEn.trim(), taglineRu: b.taglineRu.trim() }),
        ...req3("title", b),
        ...opt3("lead", b),
        ...opt3("primaryLabel", b),
        primaryHref: orNull(b.primaryHref),
        ...opt3("secondaryLabel", b),
        secondaryHref: orNull(b.secondaryHref),
        facts: b.facts.map((i) => ({ ...req3("label", i), ...req3("value", i) })),
        photos: b.images.map((i) => {
          const imageKey = heroKeyOf(i);
          return imageKey ? { imageKey } : { mediaId: i.id };
        }),
      };
    case "servicesOverview":
      return {
        type: "servicesOverview",
        mediaId: b.image?.id ?? null,
        imageKey: b.image ? null : b.imageKey,
        ...opt3("imageAlt", b),
        ...opt3("eyebrow", b),
        ...req3("title", b),
        ...opt3("lead", b),
        ...opt3("linkLabel", b),
      };
    case "slider":
      return { type: "slider" };
    case "featuredProjects":
      return { type: "featuredProjects", ...opt3("eyebrow", b), ...req3("title", b) };
    case "testimonials":
      return { type: "testimonials", ...opt3("eyebrow", b) };
    case "reviews":
      return { type: "reviews", ...req3("title", b) };
    case "projectsExplorer":
      return { type: "projectsExplorer" };
    case "contact":
      return {
        type: "contact",
        ...opt3("detailsLabel", b),
        ...req3("formTitle", b),
        // Left out while nothing differs from the usual page, so an untouched page saves as it was.
        ...(areDefaultCards(b.cards) ? {} : { cards: b.cards.map((c) => ({ source: c.source, icon: c.icon, ...opt3("title", c), ...opt3("text", c), linkHref: orNull(c.linkHref) })) }),
        ...(b.showMap ? {} : { showMap: false }),
        ...(b.showRequest ? {} : { showRequest: false }),
      };
  }
}

const MAP_LINK = /^https:\/\/www\.google\.com\/maps\/embed/i;

/** A link with its own label (both or neither), as the server checks it; the message goes on the link field. */
function checkLabelledLink(labelKa: string, labelEn: string, labelRu: string, href: string, what: string, t: Translate): string | undefined {
  const hasLabel = !!(labelKa.trim() || labelEn.trim() || labelRu.trim());
  const hasHref = !!href.trim();
  if (hasLabel !== hasHref || (hasHref && !labelKa.trim())) return t("Give the {what} a Georgian label and a link, or leave both empty.", { what: t(what) });
  if (hasHref && !isSafeHref(href.trim())) return t("Use a link starting with https://, http://, mailto:, tel: or a site path like /contact.");
  return undefined;
}

/** Browser-side checks with the same keys the server uses (`blocks.N.field`). The server checks again. */
export function validateSection(b: Section, i: number, e: Record<string, string>, t: Translate) {
  validateBody(b, `blocks.${i}.`, e, t);
}

function validateBody(b: SectionBody, prefix: string, e: Record<string, string>, t: Translate) {
  const k = (f: string) => `${prefix}${f}`;
  switch (b.type) {
    case "heading":
      if (!b.textKa.trim()) e[k("textKa")] = t("Georgian heading text is required.");
      break;
    case "text":
      if (isEmptyDoc(b.docKa)) e[k("docKa")] = t("Georgian text is required.");
      break;
    case "image":
      if (!b.image) e[k("mediaId")] = t("Choose or upload an image.");
      break;
    case "banner": {
      if (!b.image) e[k("mediaId")] = t("Choose or upload a photo.");
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      const hasLabel = !!(b.buttonLabelKa.trim() || b.buttonLabelEn.trim() || b.buttonLabelRu.trim());
      const hasHref = !!b.buttonHref.trim();
      if (hasLabel !== hasHref || (hasHref && !b.buttonLabelKa.trim())) e[k("buttonHref")] = t("Give the button a Georgian label and a link, or leave both empty.");
      else if (hasHref && !isSafeHref(b.buttonHref.trim())) e[k("buttonHref")] = t("Use a link starting with https://, http://, mailto:, tel: or a site path like /contact.");
      break;
    }
    case "gallery":
      if (b.images.length < 2) e[k("mediaIds")] = t("Choose at least 2 photos.");
      else if (b.images.length > 30) e[k("mediaIds")] = t("At most 30 photos.");
      break;
    case "textImage":
      if (!b.image) e[k("mediaId")] = t("Choose or upload a photo.");
      if (isEmptyDoc(b.docKa)) e[k("docKa")] = t("Georgian text is required.");
      break;
    case "cards":
      if (b.items.length < 1) e[k("items")] = t("Add at least one card.");
      else if (b.items.length > 12) e[k("items")] = t("At most 12 cards.");
      b.items.forEach((item, j) => {
        if (!item.titleKa.trim()) e[k(`items.${j}.titleKa`)] = t("Card {value}: Georgian title is required.", { value: j + 1 });
      });
      break;
    case "button":
      if (b.items.length < 1) e[k("items")] = t("Add at least one button.");
      else if (b.items.length > 3) e[k("items")] = t("At most 3 buttons.");
      b.items.forEach((item, j) => {
        if (!item.labelKa.trim()) e[k(`items.${j}.labelKa`)] = t("Button {value}: Georgian label is required.", { value: j + 1 });
        if (!item.href.trim()) e[k(`items.${j}.href`)] = t("Button {value}: add a link.", { value: j + 1 });
        else if (!isSafeHref(item.href.trim())) e[k(`items.${j}.href`)] = t("Button {value}: use a link starting with https://, mailto:, tel: or a site path like /contact.", { value: j + 1 });
      });
      break;
    case "list":
      if (b.items.length < 1) e[k("items")] = t("Add at least one point.");
      else if (b.items.length > 30) e[k("items")] = t("At most 30 points.");
      b.items.forEach((item, j) => {
        if (!item.textKa.trim()) e[k(`items.${j}.textKa`)] = t("Point {value}: Georgian text is required.", { value: j + 1 });
      });
      break;
    case "quote":
      if (!b.textKa.trim()) e[k("textKa")] = t("Georgian quote text is required.");
      break;
    case "divider":
      break;
    case "video":
      if (!parseVideoUrl(b.url)) e[k("url")] = t("Paste a link to one YouTube or Vimeo video, e.g. https://www.youtube.com/watch?v=…");
      break;
    case "embed":
      if (!MAP_LINK.test(extractIframeSrc(b.url)) && !parseVideoUrl(extractIframeSrc(b.url))) e[k("url")] = t("Paste the map's embed code from Google Maps (Share → Embed a map).");
      if (!b.titleKa.trim()) e[k("titleKa")] = t("A Georgian title is required (screen readers announce it).");
      break;
    case "columns":
      if (b.columns.length < 1 || b.columns.length > 3) e[k("columns")] = t("Use 1, 2 or 3 columns.");
      b.columns.forEach((column, c) => {
        const limit = columnLimit(b.columns.length);
        if (column.items.length > limit) e[k(`columns.${c}.items`)] = b.columns.length === 1 ? t("At most {limit} pieces.", { limit }) : t("Column {value}: at most {limit} items.", { value: c + 1, limit });
        column.items.forEach((item, j) => validateBody(item, `${prefix}columns.${c}.items.${j}.`, e, t));
      });
      break;
    case "feature": {
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      if (isEmptyDoc(b.docKa)) e[k("docKa")] = t("Georgian text is required.");
      // The teaser's points, figures and link are saved with either look, so they are always checked.
      if (b.points.length > 6) e[k("points")] = t("At most 6 points.");
      b.points.forEach((item, j) => {
        if (!item.titleKa.trim()) e[k(`points.${j}.titleKa`)] = t("Point {value}: Georgian title is required.", { value: j + 1 });
        if (!item.bodyKa.trim()) e[k(`points.${j}.bodyKa`)] = t("Point {value}: Georgian text is required.", { value: j + 1 });
      });
      if (b.stats.length > 6) e[k("stats")] = t("At most 6 figures.");
      b.stats.forEach((item, j) => {
        if (!item.valueKa.trim()) e[k(`stats.${j}.valueKa`)] = t("Figure {value}: Georgian number is required.", { value: j + 1 });
        if (!item.labelKa.trim()) e[k(`stats.${j}.labelKa`)] = t("Figure {value}: Georgian label is required.", { value: j + 1 });
      });
      const link = checkLabelledLink(b.linkLabelKa, b.linkLabelEn, b.linkLabelRu, b.linkHref, msg("link"), t);
      if (link) e[k("linkHref")] = link;
      break;
    }
    case "points":
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      if (b.items.length < 1) e[k("items")] = t("Add at least one point.");
      else if (b.items.length > 12) e[k("items")] = t("At most 12 points.");
      b.items.forEach((item, j) => {
        if (!item.titleKa.trim()) e[k(`items.${j}.titleKa`)] = t("Point {value}: Georgian title is required.", { value: j + 1 });
        if (!item.bodyKa.trim()) e[k(`items.${j}.bodyKa`)] = t("Point {value}: Georgian text is required.", { value: j + 1 });
      });
      break;
    case "stats":
      if (b.items.length < 1) e[k("items")] = t("Add at least one figure.");
      else if (b.items.length > 8) e[k("items")] = t("At most 8 figures.");
      b.items.forEach((item, j) => {
        if (!item.valueKa.trim()) e[k(`items.${j}.valueKa`)] = t("Figure {value}: Georgian number is required.", { value: j + 1 });
        if (!item.labelKa.trim()) e[k(`items.${j}.labelKa`)] = t("Figure {value}: Georgian label is required.", { value: j + 1 });
      });
      break;
    case "steps":
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      if (b.items.length < 1) e[k("items")] = t("Add at least one step.");
      else if (b.items.length > 12) e[k("items")] = t("At most 12 steps.");
      b.items.forEach((item, j) => {
        if (!item.titleKa.trim()) e[k(`items.${j}.titleKa`)] = t("Step {value}: Georgian title is required.", { value: j + 1 });
      });
      break;
    case "faq":
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      if (b.items.length < 1) e[k("items")] = t("Add at least one question.");
      else if (b.items.length > 30) e[k("items")] = t("At most 30 questions.");
      b.items.forEach((item, j) => {
        if (!item.qKa.trim()) e[k(`items.${j}.qKa`)] = t("Question {value}: Georgian question is required.", { value: j + 1 });
        if (!item.aKa.trim()) e[k(`items.${j}.aKa`)] = t("Question {value}: Georgian answer is required.", { value: j + 1 });
      });
      break;
    case "team":
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      break;
    case "servicesList":
      break;
    case "hero": {
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      const primary = checkLabelledLink(b.primaryLabelKa, b.primaryLabelEn, b.primaryLabelRu, b.primaryHref, msg("main button"), t);
      if (primary) e[k("primaryHref")] = primary;
      const secondary = checkLabelledLink(b.secondaryLabelKa, b.secondaryLabelEn, b.secondaryLabelRu, b.secondaryHref, msg("second button"), t);
      if (secondary) e[k("secondaryHref")] = secondary;
      if (b.facts.length > 4) e[k("facts")] = t("At most 4 facts.");
      if (b.images.length > HERO_PHOTOS_MAX) e[k("photos")] = t("At most {HERO_PHOTOS_MAX} photos.", { HERO_PHOTOS_MAX });
      b.facts.forEach((item, j) => {
        if (!item.labelKa.trim()) e[k(`facts.${j}.labelKa`)] = t("Fact {value}: Georgian label is required.", { value: j + 1 });
        if (!item.valueKa.trim()) e[k(`facts.${j}.valueKa`)] = t("Fact {value}: Georgian value is required.", { value: j + 1 });
      });
      break;
    }
    case "servicesOverview":
    case "featuredProjects":
    case "reviews":
      if (!b.titleKa.trim()) e[k("titleKa")] = t("Georgian title is required.");
      break;
    case "contact":
      if (!b.formTitleKa.trim()) e[k("formTitleKa")] = t("The Georgian line beside the request button is required.");
      if (b.cards.length > CONTACT_CARDS_MAX) e[k("cards")] = t("At most {max} cards.", { max: CONTACT_CARDS_MAX });
      b.cards.forEach((c, j) => {
        if (c.source === "custom" && !c.titleKa.trim()) e[k(`cards.${j}.titleKa`)] = t("Card {value}: Georgian title is required.", { value: j + 1 });
        if (c.linkHref.trim() && !isSafeHref(c.linkHref.trim())) e[k(`cards.${j}.linkHref`)] = t("Use a link starting with https://, http://, mailto:, tel: or a site path like /contact.");
      });
      break;
    case "slider":
    case "testimonials":
    case "projectsExplorer":
      break;
  }
}

/**
 * What to pick photos for: a section's main photo, its gallery, one card's photo, a photo inside
 * columns, or one photo of a list (`slot`: the photo at `index`, replaced by the one picked).
 */
export type PickTarget = { key: string; kind: "image" | "gallery" | "card" | "element" | "slot"; cardKey?: string; elementKey?: string; index?: number };

/**
 * The home page opening's photos as the editor lists them. The API sends built-in ones by key; an
 * opening with none shows the website's three, so each one can be changed, moved or removed.
 */
function heroImages(images: (ApiImage | { builtIn: string })[] | undefined): ApiImage[] {
  const list = (images ?? []).flatMap((i) => ("builtIn" in i ? (isHeroKey(i.builtIn) ? [builtInHeroImage(i.builtIn)] : []) : [i]));
  return list.length ? list : HERO_BUILT_IN_KEYS.map((key) => builtInHeroImage(key));
}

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
  // The picker lists uploaded photos only: the website's own ones in the opening stay where they are.
  if (target.kind === "gallery") return section.type === "gallery" ? section.images : section.type === "hero" ? section.images.filter((i) => !heroKeyOf(i)) : [];
  if (target.kind === "slot") {
    const current = section.type === "hero" || section.type === "gallery" ? section.images[target.index ?? -1] : undefined;
    return current && !heroKeyOf(current) ? [current] : [];
  }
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
  if (target.kind === "gallery" && section.type === "hero") {
    // The built-in photos keep their places; uploaded ones still picked keep theirs, and new ones follow.
    const picked = new Set(images.map((i) => i.id));
    const kept = section.images.filter((i) => heroKeyOf(i) || picked.has(i.id));
    const added = images.filter((i) => !kept.some((k) => k.id === i.id));
    return { images: [...kept, ...added].slice(0, HERO_PHOTOS_MAX) } as Partial<Section>;
  }
  if (target.kind === "gallery") return { images } as Partial<Section>;
  if (target.kind === "slot" && (section.type === "hero" || section.type === "gallery")) {
    const image = images[0];
    const index = target.index ?? -1;
    if (!image || index < 0 || index >= section.images.length) return null;
    return { images: section.images.map((i, j) => (j === index ? image : i)) } as Partial<Section>;
  }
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
  if (!images[0]) return null;
  // An uploaded photo replaces a built-in one.
  return (section.type === "feature" || section.type === "servicesOverview" ? { image: images[0], imageKey: null } : { image: images[0] }) as Partial<Section>;
}

type EditorProps<T extends Section> = {
  section: T;
  update: (patch: Partial<T>) => void;
  pick: (target: PickTarget) => void;
  errorFor: (field: string) => string | undefined;
  /** The admin's translator, from useT() in the component that calls these plain functions. */
  t: Translate;
};

function PhotoSlot({
  image,
  builtIn,
  onPick,
  onClear,
  label,
  error,
  wide,
}: {
  image: ApiImage | null;
  /** One of the website's own photos, shown while no photo is uploaded. */
  builtIn?: { key: string; src: string } | null;
  onPick: () => void;
  onClear?: () => void;
  label: string;
  error?: string;
  wide?: boolean;
}) {
  const t = useT();
  const shown = image?.src || builtIn?.src || undefined;
  return (
    <div className="sm:col-span-2">
      <p className="text-[0.82rem] font-medium text-ink-soft">{label}</p>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <div className={`relative overflow-hidden border border-line bg-paper-2 ${wide ? "aspect-[21/9] w-72" : "aspect-[4/3] w-56"}`}>
          {shown ? <Img src={shown} alt="" sizes="288px" /> : <span className="grid h-full place-items-center text-[0.8rem] text-muted">{t("No photo")}</span>}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onPick}>
            <ImagePlus aria-hidden className="size-4" /> {shown ? t("Change photo") : t("Choose or upload photo")}
          </Button>
          {shown && onClear && (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>{t("Remove photo")}</Button>
          )}
        </div>
      </div>
      {!image && builtIn && <p className="mt-1.5 text-[0.8rem] text-muted">{t("Built-in photo: {key}", { key: builtIn.key })}</p>}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/**
 * An ordered row of photos (a gallery, the home page opening): choose or upload, move each one
 * earlier or later, remove it. `empty`: what the row says when there are none.
 */
function PhotoList({
  label,
  hint,
  images,
  onPick,
  onChange,
  onReplace,
  addLabel = msg("Select or upload photos"),
  canAdd = true,
  error,
  empty = msg("No photos yet."),
}: {
  label: string;
  hint?: string;
  images: ApiImage[];
  onPick: () => void;
  onChange: (images: ApiImage[]) => void;
  /** Swap the photo at an index for another (a "Change" button on each photo). */
  onReplace?: (index: number) => void;
  addLabel?: string;
  canAdd?: boolean;
  error?: string;
  empty?: string;
}) {
  const t = useT();
  const editOnly = useContext(EditOnlyContext);
  return (
    <div className="sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.82rem] font-medium text-ink-soft">{label}</p>
        <AddButton type="button" variant="outline" size="sm" onClick={onPick} disabled={!canAdd}>
          <Plus aria-hidden className="size-4" />{" "}{t(addLabel)}</AddButton>
      </div>
      {hint && <p className="mt-0.5 text-[0.8rem] text-muted">{hint}</p>}
      {images.length === 0 ? (
        <p className="mt-2 border border-dashed border-line-strong px-4 py-6 text-center text-[0.85rem] text-muted">{t(empty)}</p>
      ) : (
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {images.map((img, i) => (
            <li key={`${i}-${img.id}`} className="relative aspect-square overflow-hidden">
              <Img src={img.src} alt={t("Photo {value}", { value: i + 1 })} sizes="120px" />
              {onReplace && (
                <button
                  type="button"
                  onClick={() => onReplace(i)}
                  aria-label={t("Change photo {value}", { value: i + 1 })}
                  className="absolute inset-x-1 top-1 inline-flex min-h-7 items-center justify-center gap-1 rounded bg-black/55 px-1.5 text-[0.72rem] text-white backdrop-blur-sm transition-colors hover:bg-black/75"
                >
                  <ImagePlus aria-hidden className="size-3.5 shrink-0" />
                  <span className="truncate">{t("Change")}</span>
                </button>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 text-white">
                <button type="button" aria-label={t("Move photo {value} earlier", { value: i + 1 })} disabled={i === 0} onClick={() => onChange(move(images, i, -1))} className="grid size-7 place-items-center rounded disabled:opacity-30">
                  <ArrowUp aria-hidden className="size-3.5 -rotate-90" />
                </button>
                {!editOnly && (
                  <button type="button" aria-label={t("Remove photo {value}", { value: i + 1 })} onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded">
                    <X aria-hidden className="size-3.5" />
                  </button>
                )}
                <button type="button" aria-label={t("Move photo {value} later", { value: i + 1 })} disabled={i === images.length - 1} onClick={() => onChange(move(images, i, 1))} className="grid size-7 place-items-center rounded disabled:opacity-30">
                  <ArrowDown aria-hidden className="size-3.5 -rotate-90" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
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
/** A list whose items are dragged into place by the grip on their bar (ItemBar's `handle`). */
function Reorderable<T extends { key: string }>({ items, onChange, render }: { items: T[]; onChange: (items: T[]) => void; render: (item: T, index: number, grip: ReactNode) => ReactNode }) {
  const t = useT();
  return (
    <SortableList ids={items.map((x) => x.key)} onMove={(from, to) => onChange(arrayMove(items, from, to))}>
      {items.map((item, j) => (
        <SortableItem key={item.key} id={item.key}>
          {(handle) =>
            render(
              item,
              j,
              // A single item has nowhere to go.
              items.length > 1 && (
                <button
                  type="button"
                  ref={handle.setActivatorNodeRef}
                  {...handle.attributes}
                  {...handle.listeners}
                  aria-label={t("Drag to move item {value}. With the keyboard: Space to pick up, arrow keys to move, Space to drop.", { value: j + 1 })}
                  title={t("Drag to move")}
                  className="-ml-1 grid size-7 cursor-grab touch-none place-items-center text-muted hover:bg-paper-2 hover:text-ink active:cursor-grabbing"
                >
                  <GripVertical aria-hidden className="size-4" />
                </button>
              ),
            )
          }
        </SortableItem>
      ))}
    </SortableList>
  );
}

function ItemBar({ name, index, count, min, onMove, onRemove, grip }: { name: string; index: number; count: number; min: number; onMove: (dir: -1 | 1) => void; onRemove: () => void; grip?: ReactNode }) {
  const t = useT();
  const editOnly = useContext(EditOnlyContext);
  return (
    <div className="mb-2 flex items-center justify-between">
      <div className="flex items-center gap-1">
        {grip}
        <p className="t-meta text-muted">{name.charAt(0).toUpperCase() + name.slice(1)}</p>
      </div>
      <div className="flex">
        <IconButton label={t("Move {name} earlier", { name })} icon={ArrowUp} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton label={t("Move {name} later", { name })} icon={ArrowDown} disabled={index === count - 1} onClick={() => onMove(1)} />
        {!editOnly && <IconButton label={t("Remove {name}", { name })} icon={Trash2} tone="danger" disabled={count <= min} onClick={onRemove} />}
      </div>
    </div>
  );
}

/** The values, change handlers and errors of a BiField for the three-language text `name`. */
function bi<K extends string>(name: K, from: Three<K, string>, set: (patch: never) => void, errorFor: (field: string) => string | undefined, prefix = "") {
  const key = (suffix: "Ka" | "En" | "Ru") => `${name}${suffix}` as `${K}Ka`;
  return {
    ka: from[key("Ka")],
    en: from[key("En")],
    ru: from[key("Ru")],
    onKa: (v: string) => set({ [key("Ka")]: v } as never),
    onEn: (v: string) => set({ [key("En")]: v } as never),
    onRu: (v: string) => set({ [key("Ru")]: v } as never),
    errorKa: errorFor(`${prefix}${key("Ka")}`),
    errorEn: errorFor(`${prefix}${key("En")}`),
    errorRu: errorFor(`${prefix}${key("Ru")}`),
  };
}

/** A one-line explanation inside a section form. */
function FormNote({ children }: { children: ReactNode }) {
  return <p className="text-[0.85rem] text-muted sm:col-span-2">{children}</p>;
}

/**
 * The in-page editor changes what is on the page; adding and removing is done in the admin panel. Inside
 * this provider the forms below leave out their add and remove buttons.
 */
const EditOnlyContext = createContext(false);
export function EditOnly({ children }: { children: ReactNode }) {
  return <EditOnlyContext.Provider value={true}>{children}</EditOnlyContext.Provider>;
}

/** "Add card", "Add point"…: only in the admin panel. */
function AddButton(props: ComponentProps<typeof Button>) {
  return useContext(EditOnlyContext) ? null : <Button {...props} />;
}

/** "Add:" and the kinds of piece a column can hold; only in the admin panel. */
function AddPieces({ disabled, onAdd }: { disabled: boolean; onAdd: (type: ElementType) => void }) {
  const t = useT();
  if (useContext(EditOnlyContext)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[0.8rem] text-muted">{t("Add:")}</span>
      {ELEMENT_TYPES.map((elementType) => (
        <Button key={elementType.type} type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onAdd(elementType.type)}>
          <elementType.icon aria-hidden className="size-4" /> {t(elementType.label)}
        </Button>
      ))}
    </div>
  );
}

/**
 * The form fields for one section. A plain function (no hooks), so the page form can call it and
 * then show any error messages that no field displayed.
 */
export function sectionFields({ section, update, pick, errorFor, t }: EditorProps<Section>): ReactNode {
  switch (section.type) {
    case "heading": {
      const b = section;
      return (
        <>
          <Field label={t("Size")}>
            {(a) => (
              <Select {...a} value={b.level} onChange={(e) => update({ level: Number(e.target.value) as 2 | 3 })}>
                <option value={2}>{t("Section heading (H2)")}</option>
                <option value={3}>{t("Sub-heading (H3)")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <BiField label={t("Heading")} required maxLength={150} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
        </>
      );
    }
    case "text": {
      const b = section;
      return (
        <BiRichField label={t("Text")} required ka={b.docKa} en={b.docEn} ru={b.docRu} onKa={(d) => update({ docKa: d })} onEn={(d) => update({ docEn: d })} onRu={(d) => update({ docRu: d })} errorKa={errorFor("docKa")} errorEn={errorFor("docEn")} errorRu={errorFor("docRu")} />
      );
    }
    case "image": {
      const b = section;
      return (
        <>
          <PhotoSlot label={t("Photo *")} image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <BiField label={t("Caption")} maxLength={200} ka={b.captionKa} en={b.captionEn} ru={b.captionRu} onKa={(v) => update({ captionKa: v })} onEn={(v) => update({ captionEn: v })} onRu={(v) => update({ captionRu: v })} errorKa={errorFor("captionKa")} errorEn={errorFor("captionEn")} errorRu={errorFor("captionRu")} />
        </>
      );
    }
    case "banner": {
      const b = section;
      return (
        <>
          <PhotoSlot label={t("Background photo *")} wide image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <BiField label={t("Title")} required maxLength={120} ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <BiField label={t("Short text")} multiline rows={3} maxLength={300} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
          <BiField label={t("Button label")} maxLength={40} hint={t("Optional")} ka={b.buttonLabelKa} en={b.buttonLabelEn} ru={b.buttonLabelRu} onKa={(v) => update({ buttonLabelKa: v })} onEn={(v) => update({ buttonLabelEn: v })} onRu={(v) => update({ buttonLabelRu: v })} errorKa={errorFor("buttonLabelKa")} errorEn={errorFor("buttonLabelEn")} errorRu={errorFor("buttonLabelRu")} />
          <div className="sm:col-span-2">
            <Field label={t("Button link")} error={errorFor("buttonHref")} hint={t("A site page like /contact, or a full address like https://… (needs a button label)")}>
              {(a) => <Input {...a} value={b.buttonHref} placeholder={t("/contact")} onChange={(e) => update({ buttonHref: e.target.value })} />}
            </Field>
          </div>
        </>
      );
    }
    case "gallery": {
      const b = section;
      return (
        <PhotoList
          label={t("Photos · {count} (2–30)", { count: b.images.length })}
          images={b.images}
          onPick={() => pick({ key: b.key, kind: "gallery" })}
          onChange={(images) => update({ images })}
          error={errorFor("mediaIds")}
        />
      );
    }
    case "textImage": {
      const b = section;
      return (
        <>
          <PhotoSlot label={t("Photo *")} image={b.image} onPick={() => pick({ key: b.key, kind: "image" })} error={errorFor("mediaId")} />
          <Field label={t("Photo side")}>
            {(a) => (
              <Select {...a} value={b.imageSide} onChange={(e) => update({ imageSide: e.target.value as "left" | "right" })}>
                <option value="right">{t("Photo on the right")}</option>
                <option value="left">{t("Photo on the left")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <BiField label={t("Title")} maxLength={120} hint={t("Optional")} ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <BiRichField label={t("Text")} required ka={b.docKa} en={b.docEn} ru={b.docRu} onKa={(d) => update({ docKa: d })} onEn={(d) => update({ docEn: d })} onRu={(d) => update({ docRu: d })} errorKa={errorFor("docKa")} errorEn={errorFor("docEn")} errorRu={errorFor("docRu")} />
        </>
      );
    }
    case "cards": {
      const b = section;
      const setItem = (key: string, patch: Partial<CardItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label={t("Section title")} maxLength={120} hint={t("Optional")} ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`card ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <BiField label={t("Card title")} required maxLength={80} ka={item.titleKa} en={item.titleEn} ru={item.titleRu} onKa={(v) => setItem(item.key, { titleKa: v })} onEn={(v) => setItem(item.key, { titleEn: v })} onRu={(v) => setItem(item.key, { titleRu: v })} errorKa={errorFor(`items.${j}.titleKa`)} errorEn={errorFor(`items.${j}.titleEn`)} errorRu={errorFor(`items.${j}.titleRu`)} />
                  <BiField label={t("Card text")} multiline rows={3} maxLength={300} ka={item.textKa} en={item.textEn} ru={item.textRu} onKa={(v) => setItem(item.key, { textKa: v })} onEn={(v) => setItem(item.key, { textEn: v })} onRu={(v) => setItem(item.key, { textRu: v })} errorKa={errorFor(`items.${j}.textKa`)} errorEn={errorFor(`items.${j}.textEn`)} errorRu={errorFor(`items.${j}.textRu`)} />
                  <PhotoSlot
                    label={t("Photo (optional)")}
                    image={item.image}
                    onPick={() => pick({ key: b.key, kind: "card", cardKey: item.key })}
                    onClear={() => setItem(item.key, { image: null })}
                    error={errorFor(`items.${j}.mediaId`)}
                  />
                </div>
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 12} onClick={() => update({ items: [...b.items, blankCard()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add card ({count}/12)", { count: b.items.length })}</AddButton>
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
          <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
            <div key={item.key} className="border border-line p-3">
              <ItemBar grip={grip} name={`button ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <BiField label={t("Label")} required maxLength={40} ka={item.labelKa} en={item.labelEn} ru={item.labelRu} onKa={(v) => setItem(item.key, { labelKa: v })} onEn={(v) => setItem(item.key, { labelEn: v })} onRu={(v) => setItem(item.key, { labelRu: v })} errorKa={errorFor(`items.${j}.labelKa`)} errorEn={errorFor(`items.${j}.labelEn`)} errorRu={errorFor(`items.${j}.labelRu`)} />
                <div className="sm:col-span-2">
                  <Field label={t("Link")} required error={errorFor(`items.${j}.href`)} hint={t("A site page like /contact, a phone number like tel:+995…, or a full address like https://…")}>
                    {(a) => <Input {...a} value={item.href} placeholder={t("/contact")} onChange={(e) => setItem(item.key, { href: e.target.value })} />}
                  </Field>
                </div>
                <Field label={t("Look")}>
                  {(a) => (
                    <Select {...a} value={item.look} onChange={(e) => setItem(item.key, { look: e.target.value as ButtonLook })}>
                      <option value="primary">{t("Filled button")}</option>
                      <option value="secondary">{t("Outlined button")}</option>
                      <option value="link">{t("Text link")}</option>
                    </Select>
                  )}
                </Field>
                <div className="self-end pb-2">
                  <Toggle label={t("Open in a new tab")} checked={item.newTab} onChange={(v) => setItem(item.key, { newTab: v })} />
                </div>
              </div>
            </div>
          )} />
          <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 3} onClick={() => update({ items: [...b.items, blankButton()] })}>
            <Plus aria-hidden className="size-4" />{" "}{t("Add button ({count}/3)", { count: b.items.length })}</AddButton>
          {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
        </div>
      );
    }
    case "list": {
      const b = section;
      const setItem = (key: string, patch: Partial<ListItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <Field label={t("Style")}>
            {(a) => (
              <Select {...a} value={b.ordered ? "numbered" : "bulleted"} onChange={(e) => update({ ordered: e.target.value === "numbered" })}>
                <option value="bulleted">{t("Bulleted (•)")}</option>
                <option value="numbered">{t("Numbered (1, 2, 3)")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`point ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <BiField label={t("Text")} required maxLength={300} ka={item.textKa} en={item.textEn} ru={item.textRu} onKa={(v) => setItem(item.key, { textKa: v })} onEn={(v) => setItem(item.key, { textEn: v })} onRu={(v) => setItem(item.key, { textRu: v })} errorKa={errorFor(`items.${j}.textKa`)} errorEn={errorFor(`items.${j}.textEn`)} errorRu={errorFor(`items.${j}.textRu`)} />
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 30} onClick={() => update({ items: [...b.items, blankListItem()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add point ({count}/30)", { count: b.items.length })}</AddButton>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "quote": {
      const b = section;
      return (
        <>
          <BiField label={t("Quote")} required multiline rows={3} maxLength={500} ka={b.textKa} en={b.textEn} ru={b.textRu} onKa={(v) => update({ textKa: v })} onEn={(v) => update({ textEn: v })} onRu={(v) => update({ textRu: v })} errorKa={errorFor("textKa")} errorEn={errorFor("textEn")} errorRu={errorFor("textRu")} />
          <BiField label={t("Who said it")} hint={t("Optional")} maxLength={120} ka={b.sourceKa} en={b.sourceEn} ru={b.sourceRu} onKa={(v) => update({ sourceKa: v })} onEn={(v) => update({ sourceEn: v })} onRu={(v) => update({ sourceRu: v })} errorKa={errorFor("sourceKa")} errorEn={errorFor("sourceEn")} errorRu={errorFor("sourceRu")} />
        </>
      );
    }
    case "divider": {
      const b = section;
      return (
        <>
          <Field label={t("Kind")}>
            {(a) => (
              <Select {...a} value={b.variant} onChange={(e) => update({ variant: e.target.value as DividerVariant })}>
                <option value="line">{t("A thin line")}</option>
                <option value="space">{t("Empty space")}</option>
              </Select>
            )}
          </Field>
          <Field label={t("Size")}>
            {(a) => (
              <Select {...a} value={b.size} onChange={(e) => update({ size: e.target.value as Size3 })}>
                <option value="small">{t("Small")}</option>
                <option value="medium">{t("Medium")}</option>
                <option value="large">{t("Large")}</option>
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
            <Field label={t("Video link")} required error={errorFor("url")} hint={t("Copy the address of the video on YouTube or Vimeo and paste it here.")}>
              {(a) => <Input {...a} value={b.url} placeholder={t("https://www.youtube.com/watch?v=…")} onChange={(e) => update({ url: e.target.value })} />}
            </Field>
          </div>
          <BiField label={t("Caption")} hint={t("Optional")} maxLength={200} ka={b.captionKa} en={b.captionEn} ru={b.captionRu} onKa={(v) => update({ captionKa: v })} onEn={(v) => update({ captionEn: v })} onRu={(v) => update({ captionRu: v })} errorKa={errorFor("captionKa")} errorEn={errorFor("captionEn")} errorRu={errorFor("captionRu")} />
        </>
      );
    }
    case "embed": {
      const b = section;
      return (
        <>
          <div className="sm:col-span-2">
            <Field label={t("Map")} required error={errorFor("url")} hint={t("In Google Maps: Share → Embed a map → Copy HTML, then paste it here. Only the map address is kept.")}>
              {(a) => <Input {...a} value={b.url} placeholder={t("https://www.google.com/maps/embed?pb=…")} onChange={(e) => update({ url: extractIframeSrc(e.target.value) })} />}
            </Field>
          </div>
          <BiField label={t("Title")} required maxLength={120} hint={t("Names the map for screen readers, e.g. “Our office”.")} ka={b.titleKa} en={b.titleEn} ru={b.titleRu} onKa={(v) => update({ titleKa: v })} onEn={(v) => update({ titleEn: v })} onRu={(v) => update({ titleRu: v })} errorKa={errorFor("titleKa")} errorEn={errorFor("titleEn")} errorRu={errorFor("titleRu")} />
          <Field label={t("Height")}>
            {(a) => (
              <Select {...a} value={b.height} onChange={(e) => update({ height: e.target.value as Size3 })}>
                <option value="small">{t("Small")}</option>
                <option value="medium">{t("Medium")}</option>
                <option value="large">{t("Large")}</option>
              </Select>
            )}
          </Field>
        </>
      );
    }
    case "columns":
      return columnsFields({ section, update, pick, errorFor, t });
    case "feature": {
      const b = section;
      const builtIn = !b.image && b.imageKey ? { key: b.imageKey, src: builtInImage(b.imageKey)?.src ?? "" } : null;
      return (
        <>
          <PhotoSlot
            label={t("Photo (optional)")}
            image={b.image}
            builtIn={builtIn}
            onPick={() => pick({ key: b.key, kind: "image" })}
            onClear={() => update({ image: null, imageKey: null })}
            error={errorFor("mediaId") ?? errorFor("imageKey")}
          />
          <Field label={t("Photo side")}>
            {(a) => (
              <Select {...a} value={b.imageSide} onChange={(e) => update({ imageSide: e.target.value as "left" | "right" })}>
                <option value="left">{t("Photo on the left")}</option>
                <option value="right">{t("Photo on the right")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <BiField label={t("Photo description")} maxLength={200} hint={t("Only used for the built-in photo. Uploaded photos have their own description.")} {...bi("imageAlt", b, update, errorFor)} />
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
          <BiRichField label={t("Text")} required ka={b.docKa} en={b.docEn} ru={b.docRu} onKa={(d) => update({ docKa: d })} onEn={(d) => update({ docEn: d })} onRu={(d) => update({ docRu: d })} errorKa={errorFor("docKa")} errorEn={errorFor("docEn")} errorRu={errorFor("docRu")} />
          <BiField label={t("Quote")} multiline rows={3} maxLength={400} hint={t("Optional")} {...bi("quote", b, update, errorFor)} />
          <BiField label={t("Who said it")} maxLength={120} hint={t("Optional")} {...bi("quoteSource", b, update, errorFor)} />
          <Field label={t("Look")}>
            {(a) => (
              <Select {...a} value={b.look} onChange={(e) => update({ look: e.target.value as FeatureLook })}>
                <option value="story">{t("Story (photo beside text)")}</option>
                <option value="teaser">{t("Story with points, figures and a link")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          {b.look === "teaser" && teaserFields(b, update, errorFor, t)}
        </>
      );
    }
    case "points": {
      const b = section;
      const setItem = (key: string, patch: Partial<PointItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
          <BiField label={t("Short intro")} multiline rows={3} maxLength={400} hint={t("Optional")} {...bi("lead", b, update, errorFor)} />
          <BiField label={t("Note under the points")} maxLength={300} hint={t("Optional")} {...bi("note", b, update, errorFor)} />
          <Field label={t("Layout")}>
            {(a) => (
              <Select {...a} value={b.layout} onChange={(e) => update({ layout: e.target.value as PointsLayout })}>
                <option value="side">{t("Heading beside the points")}</option>
                <option value="stacked">{t("Heading above the points")}</option>
              </Select>
            )}
          </Field>
          <Field label={t("Look")}>
            {(a) => (
              <Select {...a} value={b.look} onChange={(e) => update({ look: e.target.value as PointsLook })}>
                <option value="tiles">{t("Glass tiles, two per row")}</option>
                <option value="ruled">{t("Glass cards with a gold bullet")}</option>
                <option value="cards">{t("Glass cards, three per row")}</option>
              </Select>
            )}
          </Field>
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`point ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <BiField label={t("Title")} required maxLength={120} {...bi("title", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("Text")} required multiline rows={3} maxLength={600} {...bi("body", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("Small line")} maxLength={160} hint={t("Optional small line, e.g. Best for: …")} {...bi("extra", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                </div>
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 12} onClick={() => update({ items: [...b.items, blankPoint()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add point ({count}/12)", { count: b.items.length })}</AddButton>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "stats": {
      const b = section;
      const setItem = (key: string, patch: Partial<StatItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label={t("Name of the figures")} maxLength={80} hint={t("Optional. Not shown; read out by screen readers, e.g. “Key figures”.")} {...bi("label", b, update, errorFor)} />
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`figure ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <BiField label={t("Number")} required maxLength={20} hint={t("e.g. 15+ or 120")} {...bi("value", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("What it counts")} required maxLength={80} hint={t("e.g. Years of work")} {...bi("label", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("Note")} maxLength={200} hint={t("Optional")} {...bi("note", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                </div>
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 8} onClick={() => update({ items: [...b.items, blankStat()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add figure ({count}/8)", { count: b.items.length })}</AddButton>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "steps": {
      const b = section;
      const setItem = (key: string, patch: Partial<StepItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
          <Field label={t("Step markers")}>
            {(a) => (
              <Select {...a} value={b.marker} onChange={(e) => update({ marker: e.target.value as StepsMarker })}>
                <option value="number">{t("Numbered 01, 02…")}</option>
                <option value="label">{t("Your own labels, e.g. years")}</option>
              </Select>
            )}
          </Field>
          <div className="max-sm:hidden" />
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`step ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {b.marker === "label" && <BiField label={t("Label")} maxLength={20} hint={t("e.g. 2015")} {...bi("label", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />}
                  <BiField label={t("Title")} required maxLength={120} {...bi("title", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("Text")} multiline rows={3} maxLength={600} hint={t("Optional")} {...bi("body", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                </div>
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 12} onClick={() => update({ items: [...b.items, blankStep()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add step ({count}/12)", { count: b.items.length })}</AddButton>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "faq": {
      const b = section;
      const setItem = (key: string, patch: Partial<FaqItem>) => update({ items: b.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
      return (
        <>
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
          <div className="space-y-3 sm:col-span-2">
            <Reorderable items={b.items} onChange={(next) => update({ items: next })} render={(item, j, grip) => (
              <div key={item.key} className="border border-line p-3">
                <ItemBar grip={grip} name={`question ${j + 1}`} index={j} count={b.items.length} min={1} onMove={(dir) => update({ items: move(b.items, j, dir) })} onRemove={() => update({ items: b.items.filter((x) => x.key !== item.key) })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <BiField label={t("Question")} required maxLength={200} {...bi("q", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                  <BiField label={t("Answer")} required multiline rows={4} maxLength={2000} {...bi("a", item, (p) => setItem(item.key, p), errorFor, `items.${j}.`)} />
                </div>
              </div>
            )} />
            <AddButton type="button" variant="ghost" size="sm" disabled={b.items.length >= 30} onClick={() => update({ items: [...b.items, blankFaq()] })}>
              <Plus aria-hidden className="size-4" />{" "}{t("Add question ({count}/30)", { count: b.items.length })}</AddButton>
            {errorFor("items") && <FieldError>{errorFor("items")}</FieldError>}
          </div>
        </>
      );
    }
    case "team": {
      const b = section;
      return (
        <>
          <FormNote>{t("The people come from Team in the admin panel.")}</FormNote>
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
        </>
      );
    }
    case "servicesList":
      return <FormNote>{t("The services come from Services in the admin panel.")}</FormNote>;
    case "hero":
      return heroFields(section, update, pick, errorFor, t);
    case "servicesOverview": {
      const b = section;
      return (
        <>
          <FormNote>{t("The visible services from Services in the admin panel, as dark glass cards with a gold icon, the name and the one-line summary. A card opens the service’s details (its “What’s included” list) with a request button.")}</FormNote>
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} hint={t("Under the gold rule, on the left.")} {...bi("title", b, update, errorFor)} />
          <BiField label={t("Link label")} maxLength={60} hint={t("Optional, e.g. All services. Links to the Services page, on the right.")} {...bi("linkLabel", b, update, errorFor)} />
        </>
      );
    }
    case "slider":
      return <FormNote>{t("Slides come from Slides in the admin panel.")}</FormNote>;
    case "featuredProjects": {
      const b = section;
      return (
        <>
          <FormNote>{t("The website no longer shows projects: this section is empty. You can delete it.")}</FormNote>
          <BiField label={t("Small line above the title")} maxLength={80} hint={t("Optional")} {...bi("eyebrow", b, update, errorFor)} />
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
        </>
      );
    }
    case "testimonials": {
      const b = section;
      return (
        <>
          <FormNote>{t("Shows the published quotes from Testimonials in the admin panel, one at a time in a dark glass panel.")}</FormNote>
          <BiField label={t("Title")} maxLength={80} hint={t("Optional. Under the gold rule. Empty = “What clients say”.")} {...bi("eyebrow", b, update, errorFor)} />
        </>
      );
    }
    case "reviews": {
      const b = section;
      return (
        <>
          <FormNote>{t("Shows the visitor reviews you approve under Reviews in the admin panel, as dark glass cards beside the average rating, with the form to write one.")}</FormNote>
          <BiField label={t("Title")} required maxLength={150} {...bi("title", b, update, errorFor)} />
        </>
      );
    }
    case "projectsExplorer":
      return <FormNote>{t("The projects come from Projects in the admin panel. Visitors can filter them by category and search them.")}</FormNote>;
    case "contact": {
      const b = section;
      return (
        <>
          <FormNote>{t("Cards with the ways to reach you, then the map, then a line with the button that opens the call request form. Requests arrive under Inquiries.")}</FormNote>
          {contactCardFields(b, update, errorFor, t)}
          <div className="space-y-3 sm:col-span-2">
            <Toggle checked={b.showMap} onChange={(showMap) => update({ showMap })} label={t("Show the map")} description={t("Its place comes from the address or coordinates in Settings.")} />
            <Toggle checked={b.showRequest} onChange={(showRequest) => update({ showRequest })} label={t("Show the request line")} description={t("The last box of the page, with the button that opens the call request form.")} />
          </div>
          <BiField label={t("Line beside the request button")} required maxLength={150} {...bi("formTitle", b, update, errorFor)} />
          <BiField label={t("Name of the contact details")} maxLength={80} hint={t("Optional. Not shown: screen readers announce it.")} {...bi("detailsLabel", b, update, errorFor)} />
        </>
      );
    }
  }
}

type ContactSection = Extract<Section, { type: "contact" }>;

const CARD_SOURCE_LABEL: Record<ContactCardSource, string> = {
  phone: msg("Phone"),
  email: msg("Email"),
  address: msg("Address"),
  hours: msg("Working hours"),
  social: msg("Social links"),
  custom: msg("Your own card"),
};

/** The Contact page's cards: add, edit, reorder, remove. A plain function. */
function contactCardFields(b: ContactSection, update: (patch: Partial<ContactSection>) => void, errorFor: (field: string) => string | undefined, t: Translate): ReactNode {
  const setCard = (key: string, patch: Partial<ContactCardItem>) => update({ cards: b.cards.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
  // Chosen on the page itself (Edit page).
  const ownPhoto = (key: string) => b.style.elements?.[`cards.${key}.icon`]?.photo;
  const removePhoto = (key: string) => update({ style: { ...b.style, elements: patchElement(b.style.elements, `cards.${key}.icon`, { photo: null }) } });
  return (
    <div className="space-y-3 sm:col-span-2">
      <p className="text-[0.82rem] font-medium text-ink-soft">{t("Cards · {count} (0–{max})", { count: b.cards.length, max: CONTACT_CARDS_MAX })}</p>
      <p className="text-[0.8rem] text-muted">{t("A card from Settings shows what Settings has wherever you leave a box empty; what you write here is shown instead, on this page only.")}</p>
      <Reorderable items={b.cards} onChange={(cards) => update({ cards })} render={(card, j, grip) => (
        <div key={card.key} role="group" aria-label={t("Card {value}: {name}", { value: j + 1, name: t(CARD_SOURCE_LABEL[card.source]) })} className="border border-line p-3">
          <ItemBar grip={grip} name={t("Card {value}: {name}", { value: j + 1, name: t(CARD_SOURCE_LABEL[card.source]) })} index={j} count={b.cards.length} min={0} onMove={(dir) => update({ cards: move(b.cards, j, dir) })} onRemove={() => update({ cards: b.cards.filter((x) => x.key !== card.key) })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("What it shows")} error={errorFor(`cards.${j}.source`)}>
              {(a) => (
                <Select
                  {...a}
                  value={card.source}
                  onChange={(e) => {
                    const source = e.target.value as ContactCardSource;
                    // The icon follows, unless another one was picked for this card.
                    setCard(card.key, { source, ...(card.icon === defaultCardIcon(card.source) ? { icon: defaultCardIcon(source) } : {}) });
                  }}
                >
                  {CONTACT_CARD_SOURCES.map((source) => (
                    <option key={source} value={source}>{t(CARD_SOURCE_LABEL[source])}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t("Icon")} error={errorFor(`cards.${j}.icon`)}>
              {(a) => (
                <Select {...a} value={card.icon} onChange={(e) => setCard(card.key, { icon: e.target.value as ContactCardIcon })}>
                  {ICON_GROUPS.map((group) => (
                    <optgroup key={group.label} label={t(group.label)}>
                      {group.icons.map((icon) => (
                        <option key={icon.name} value={icon.name}>{t(icon.label)}</option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              )}
            </Field>
            {ownPhoto(card.key) && (
              <div className="flex items-center gap-3 self-end pb-2 text-[0.82rem] text-ink-soft">
                {t("Your own photo is shown instead of the icon.")}
                <Button type="button" variant="ghost" size="sm" onClick={() => removePhoto(card.key)}>{t("Remove photo")}</Button>
              </div>
            )}
            {card.source !== "custom" && <ContactSettingsValue source={card.source} />}
            <BiField label={t("Card title")} required={card.source === "custom"} maxLength={80} hint={card.source === "custom" ? undefined : t("Optional. Empty = the usual title, in each language.")} {...bi("title", card, (p) => setCard(card.key, p), errorFor, `cards.${j}.`)} />
            <BiField label={t("Card text")} multiline rows={2} maxLength={300} hint={card.source === "custom" ? t("Optional") : card.source === "social" ? t("Optional. Shown above the profile buttons.") : t("Optional. Empty = the text from Settings.")} {...bi("text", card, (p) => setCard(card.key, p), errorFor, `cards.${j}.`)} />
            {card.source !== "social" && (
              <div className="sm:col-span-2">
                <Field label={t("Card link")} error={errorFor(`cards.${j}.linkHref`)} hint={card.source === "custom" ? t("Optional. Where a click on the card leads: https://…, tel:+995…, mailto:… or a site page like /about.") : t("Optional. Empty = the usual one: calls the number, writes to the email or opens the map.")}>
                  {(a) => <Input {...a} value={card.linkHref} onChange={(e) => setCard(card.key, { linkHref: e.target.value })} />}
                </Field>
              </div>
            )}
          </div>
        </div>
      )} />
      <AddButton type="button" variant="ghost" size="sm" disabled={b.cards.length >= CONTACT_CARDS_MAX} onClick={() => update({ cards: [...b.cards, blankContactCard("custom")] })}>
        <Plus aria-hidden className="size-4" />{" "}{t("Add card ({count}/12)", { count: b.cards.length })}</AddButton>
      {errorFor("cards") && <FieldError>{errorFor("cards")}</FieldError>}
    </div>
  );
}

type FeatureSection = Extract<Section, { type: "feature" }>;

/** The teaser look's points, figures and link. A plain function. */
function teaserFields(b: FeatureSection, update: (patch: Partial<FeatureSection>) => void, errorFor: (field: string) => string | undefined, t: Translate): ReactNode {
  const setPoint = (key: string, patch: Partial<TeaserPoint>) => update({ points: b.points.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
  const setStat = (key: string, patch: Partial<TeaserStat>) => update({ stats: b.stats.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
  return (
    <>
      <div className="space-y-3 sm:col-span-2">
        <p className="text-[0.82rem] font-medium text-ink-soft">{t("Points · {count} (0–6)", { count: b.points.length })}</p>
        <Reorderable items={b.points} onChange={(next) => update({ points: next })} render={(item, j, grip) => (
          <div key={item.key} className="border border-line p-3">
            <ItemBar grip={grip} name={`point ${j + 1}`} index={j} count={b.points.length} min={0} onMove={(dir) => update({ points: move(b.points, j, dir) })} onRemove={() => update({ points: b.points.filter((x) => x.key !== item.key) })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <BiField label={t("Title")} required maxLength={120} {...bi("title", item, (p) => setPoint(item.key, p), errorFor, `points.${j}.`)} />
              <BiField label={t("Text")} required multiline rows={3} maxLength={400} {...bi("body", item, (p) => setPoint(item.key, p), errorFor, `points.${j}.`)} />
            </div>
          </div>
        )} />
        <AddButton type="button" variant="ghost" size="sm" disabled={b.points.length >= 6} onClick={() => update({ points: [...b.points, blankTeaserPoint()] })}>
          <Plus aria-hidden className="size-4" />{" "}{t("Add point ({count}/6)", { count: b.points.length })}</AddButton>
        {errorFor("points") && <FieldError>{errorFor("points")}</FieldError>}
      </div>
      <div className="space-y-3 sm:col-span-2">
        <p className="text-[0.82rem] font-medium text-ink-soft">{t("Figures · {count} (0–6)", { count: b.stats.length })}</p>
        <Reorderable items={b.stats} onChange={(next) => update({ stats: next })} render={(item, j, grip) => (
          <div key={item.key} className="border border-line p-3">
            <ItemBar grip={grip} name={`figure ${j + 1}`} index={j} count={b.stats.length} min={0} onMove={(dir) => update({ stats: move(b.stats, j, dir) })} onRemove={() => update({ stats: b.stats.filter((x) => x.key !== item.key) })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <BiField label={t("Number")} required maxLength={20} hint={t("e.g. 15+ or 120")} {...bi("value", item, (p) => setStat(item.key, p), errorFor, `stats.${j}.`)} />
              <BiField label={t("What it counts")} required maxLength={80} hint={t("e.g. Years of work")} {...bi("label", item, (p) => setStat(item.key, p), errorFor, `stats.${j}.`)} />
            </div>
          </div>
        )} />
        <AddButton type="button" variant="ghost" size="sm" disabled={b.stats.length >= 6} onClick={() => update({ stats: [...b.stats, blankTeaserStat()] })}>
          <Plus aria-hidden className="size-4" />{" "}{t("Add figure ({count}/6)", { count: b.stats.length })}</AddButton>
        {errorFor("stats") && <FieldError>{errorFor("stats")}</FieldError>}
      </div>
      <BiField label={t("Link label")} maxLength={60} hint={t("Optional, e.g. More about us")} {...bi("linkLabel", b, update, errorFor)} />
      <div className="sm:col-span-2">
        <Field label={t("Link")} error={errorFor("linkHref")} hint={t("A site page like /about, or a full address like https://… (needs a link label)")}>
          {(a) => <Input {...a} value={b.linkHref} placeholder={t("/about")} onChange={(e) => update({ linkHref: e.target.value })} />}
        </Field>
      </div>
    </>
  );
}

type HeroSection = Extract<Section, { type: "hero" }>;

/**
 * The home page opening, as the website draws it: the big gold line (BUILT TO LAST until changed, like the
 * logo), the title (the page's main heading), a gold rule, the intro, the gold main button and the
 * outlined second one, over photos that crossfade on the right; the facts sit at the bottom right on
 * wide screens. A plain function.
 */
function heroFields(b: HeroSection, update: (patch: Partial<HeroSection>) => void, pick: (target: PickTarget) => void, errorFor: (field: string) => string | undefined, t: Translate): ReactNode {
  const setFact = (key: string, patch: Partial<HeroFact>) => update({ facts: b.facts.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
  return (
    <>
      <FormNote>
        {t(FIXED_SECTION_NOTE)}</FormNote>
      <PhotoList
        label={t("Photos · {count} (0–{HERO_PHOTOS_MAX})", { count: b.images.length, HERO_PHOTOS_MAX })}
        hint={t("Shown full height on the right, one after another (every 5.5 s). “Change” swaps one photo for another, the arrows move it, × removes it. Wide landscape photos work best, at least 1600 px wide. With none, the website's own three photos are used.")}
        images={b.images}
        onPick={() => pick({ key: b.key, kind: "gallery" })}
        onReplace={(index) => pick({ key: b.key, kind: "slot", index })}
        onChange={(images) => update({ images })}
        addLabel={msg("Add photos")}
        canAdd={b.images.length < HERO_PHOTOS_MAX}
        error={errorFor("mediaIds") ?? errorFor("photos")}
        empty={t("None chosen: the website's built-in photos are shown.")}
      />
      <BiField label={t("Big gold line")} maxLength={60} hint={t("The largest text of the home page, above the title. Empty in every language = no line.")} {...bi("tagline", b, update, errorFor)} />
      <BiField label={t("Title")} required maxLength={200} hint={t("The main heading of the home page, under the big gold line.")} {...bi("title", b, update, errorFor)} />
      <BiField label={t("Short intro")} multiline rows={3} maxLength={400} hint={t("Optional. One or two lines under the gold rule.")} {...bi("lead", b, update, errorFor)} />
      <BiField label={t("Main button label")} maxLength={40} hint={t("Optional. The gold button.")} {...bi("primaryLabel", b, update, errorFor)} />
      <div className="sm:col-span-2">
        <Field label={t("Main button link")} error={errorFor("primaryHref")} hint={t("{REQUEST_HREF} opens the request form. Or a site page like /contact, or a full address like https://… (needs a button label).", { REQUEST_HREF })}>
          {(a) => <Input {...a} value={b.primaryHref} placeholder={REQUEST_HREF} onChange={(e) => update({ primaryHref: e.target.value })} />}
        </Field>
      </div>
      <BiField label={t("Second button label")} maxLength={40} hint={t("Optional. The outlined button beside the main one.")} {...bi("secondaryLabel", b, update, errorFor)} />
      <div className="sm:col-span-2">
        <Field label={t("Second button link")} error={errorFor("secondaryHref")} hint={t("A site page like /services, {REQUEST_HREF} for the request form, or a full address like https://… (needs a button label).", { REQUEST_HREF })}>
          {(a) => <Input {...a} value={b.secondaryHref} placeholder={t("/services")} onChange={(e) => update({ secondaryHref: e.target.value })} />}
        </Field>
      </div>
      <div className="space-y-3 sm:col-span-2">
        <p className="text-[0.82rem] font-medium text-ink-soft">{t("Facts · {count} (0–4)", { count: b.facts.length })}</p>
        <p className="text-[0.8rem] text-muted">{t("Optional. Short facts at the bottom right of the opening, beside a gold line. Shown on computer screens only; phones keep the opening short.")}</p>
        <Reorderable items={b.facts} onChange={(next) => update({ facts: next })} render={(item, j, grip) => (
          <div key={item.key} className="border border-line p-3">
            <ItemBar grip={grip} name={`fact ${j + 1}`} index={j} count={b.facts.length} min={0} onMove={(dir) => update({ facts: move(b.facts, j, dir) })} onRemove={() => update({ facts: b.facts.filter((x) => x.key !== item.key) })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <BiField label={t("Label")} required maxLength={60} hint={t("e.g. Founded")} {...bi("label", item, (p) => setFact(item.key, p), errorFor, `facts.${j}.`)} />
              <BiField label={t("Value")} required maxLength={40} hint={t("e.g. 2010")} {...bi("value", item, (p) => setFact(item.key, p), errorFor, `facts.${j}.`)} />
            </div>
          </div>
        )} />
        <AddButton type="button" variant="ghost" size="sm" disabled={b.facts.length >= 4} onClick={() => update({ facts: [...b.facts, blankFact()] })}>
          <Plus aria-hidden className="size-4" />{" "}{t("Add fact ({count}/4)", { count: b.facts.length })}</AddButton>
        {errorFor("facts") && <FieldError>{errorFor("facts")}</FieldError>}
      </div>
    </>
  );
}

/** The columns form: the number of columns, then each column's stack of elements. A plain function. */
function columnsFields({ section: b, update, pick, errorFor, t }: EditorProps<Extract<Section, { type: "columns" }>>): ReactNode {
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
  const free = b.columns.length === 1;
  const limit = columnLimit(b.columns.length);
  return (
    <>
      <Field label={t("Layout")} error={errorFor("columns")} hint={free ? t("One column: the pieces stack in the order you drag them into.") : undefined}>
        {(a) => (
          <Select {...a} value={b.columns.length} onChange={(e) => setCount(Number(e.target.value))}>
            <option value={1}>{t("Free section (one column)")}</option>
            <option value={2}>{t("2 columns side by side")}</option>
            <option value={3}>{t("3 columns side by side")}</option>
          </Select>
        )}
      </Field>
      <div className="max-sm:hidden" />
      {b.columns.map((column, c) => (
        <fieldset key={column.key} className="space-y-3 border border-line-strong p-3 sm:col-span-2">
          <legend className="px-1 text-[0.85rem] font-semibold">{free ? t("Pieces") : t("Column {value}", { value: c + 1 })}</legend>
          {column.items.length === 0 && <p className="text-[0.85rem] text-muted">{t("Empty. Add a heading, text, photo, buttons or a list below.")}</p>}
          <Reorderable
            items={column.items}
            onChange={(next) => setItems(c, next)}
            render={(element, j, grip) => {
            const prefix = `columns.${c}.items.${j}.`;
            const kind = t(ELEMENT_TYPES.find((elementType) => elementType.type === element.type)?.label ?? element.type).toLowerCase();
            const name = free ? t("{kind} {number}", { kind, number: j + 1 }) : t("{kind} {number} in column {column}", { kind, number: j + 1, column: c + 1 });
            const asSection = { ...element, style: DEFAULT_SECTION_STYLE } as Section;
            return (
              <div key={element.key} className="border border-line bg-card p-3">
                <ItemBar grip={grip} name={name} index={j} count={column.items.length} min={0} onMove={(dir) => setItems(c, move(column.items, j, dir))} onRemove={() => setItems(c, column.items.filter((x) => x.key !== element.key))} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {sectionFields({
                    section: asSection,
                    t,
                    update: (patch) => setItems(c, column.items.map((x) => (x.key === element.key ? ({ ...x, ...patch, key: x.key, type: x.type } as Element) : x))),
                    pick: () => pick({ key: b.key, kind: "element", elementKey: element.key }),
                    errorFor: (field) => errorFor(prefix + field),
                  })}
                </div>
              </div>
            );
            }}
          />
          <AddPieces disabled={column.items.length >= limit} onAdd={(type) => setItems(c, [...column.items, newElement(type)])} />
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
