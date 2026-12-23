import { z } from "zod";
import type { Config } from "../../config/env.js";
import type { BlockType, Prisma } from "../../generated/prisma/client.js";
import { optionalText, requiredText } from "../content/fields.js";
import { embedSrc, parseVideoUrl, videoEmbedSrc } from "../content/embeds.js";
import { richTextDoc, SAFE_HREF } from "../content/rich-text.js";
import { blockStyle, blockStyleInput } from "../content/style.js";
import { pick, pickDoc, toImage, type Locale } from "../media/media.serialize.js";

/**
 * Page sections ("blocks", docs/API_CONTRACTS.md §8.1). Each one is stored as a content_blocks row:
 * its texts in `data`, its photos in content_block_media (so a photo in use can't be deleted).
 */

const href = z.string().trim().max(500).regex(SAFE_HREF, "unsafe_link");

const card = z.strictObject({
  titleKa: requiredText(80),
  titleEn: optionalText(80),
  titleRu: optionalText(80),
  textKa: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v) => v ?? ""),
  textEn: optionalText(300),
  textRu: optionalText(300),
  mediaId: z.uuid().nullish(),
});

// Section bodies without their look. Columns (below) reuse the simple ones for their elements.
export const headingBody = z.strictObject({
  type: z.literal("heading"),
  level: z.union([z.literal(2), z.literal(3)]),
  textKa: requiredText(150),
  textEn: optionalText(150),
  textRu: optionalText(150),
});
export const textBody = z.strictObject({ type: z.literal("text"), docKa: richTextDoc, docEn: richTextDoc.nullish(), docRu: richTextDoc.nullish() });
export const imageBody = z.strictObject({ type: z.literal("image"), mediaId: z.uuid(), captionKa: optionalText(200), captionEn: optionalText(200), captionRu: optionalText(200) });

const buttonItem = z.strictObject({
  labelKa: requiredText(40),
  labelEn: optionalText(40),
  labelRu: optionalText(40),
  href,
  look: z.enum(["primary", "secondary", "link"]).default("primary"),
  newTab: z.boolean().default(false),
});
export const buttonBody = z.strictObject({ type: z.literal("button"), items: z.array(buttonItem).min(1).max(3) });

const listItem = z.strictObject({ textKa: requiredText(300), textEn: optionalText(300), textRu: optionalText(300) });
export const listBody = z.strictObject({ type: z.literal("list"), ordered: z.boolean(), items: z.array(listItem).min(1).max(30) });

const quoteBody = z.strictObject({
  type: z.literal("quote"),
  textKa: requiredText(500),
  textEn: optionalText(500),
  textRu: optionalText(500),
  sourceKa: optionalText(120),
  sourceEn: optionalText(120),
  sourceRu: optionalText(120),
});
const dividerBody = z.strictObject({ type: z.literal("divider"), variant: z.enum(["line", "space"]), size: z.enum(["small", "medium", "large"]) });

// A YouTube or Vimeo link; the frame address is rebuilt from it (content/embeds.ts).
const videoBody = z.strictObject({
  type: z.literal("video"),
  url: z.string().trim().max(500).refine((v) => parseVideoUrl(v) !== null, "unsupported_video"),
  captionKa: optionalText(200),
  captionEn: optionalText(200),
  captionRu: optionalText(200),
});
// A Google Maps embed address (or a video link); the title names the frame for screen readers.
const embedBody = z.strictObject({
  type: z.literal("embed"),
  url: z.string().trim().max(2000).refine((v) => embedSrc(v) !== null, "unsupported_embed"),
  titleKa: requiredText(120),
  titleEn: optionalText(120),
  titleRu: optionalText(120),
  height: z.enum(["small", "medium", "large"]),
});

// Columns hold short stacks of simple elements (no look of their own, no columns inside columns).
// One column is the "Free section": any mix of headings, text, photos, buttons and lists in one
// stack, up to 20 of them; side-by-side columns (2 or 3) hold up to 8 each.
const element = z.discriminatedUnion("type", [headingBody, textBody, imageBody, buttonBody, listBody]);
export const FREE_SECTION_MAX_ITEMS = 20;
const columnsBody = z.strictObject({
  type: z.literal("columns"),
  columns: z.union([
    z.tuple([z.strictObject({ items: z.array(element).max(FREE_SECTION_MAX_ITEMS) })]),
    z
      .array(z.strictObject({ items: z.array(element).max(8) }))
      .min(2)
      .max(3),
  ]),
});
type Element = z.output<typeof element>;

/** A column photo's place in content_block_media: column 1, item 3 → 103. */
const elementPosition = (column: number, item: number) => column * 100 + item;

// ─── Sections that rebuild the built-in pages (2026-11-28) ─────────────────

const lang = <K extends string>(name: K, max: number, required = false) => ({
  [`${name}Ka`]: required ? requiredText(max) : optionalText(max),
  [`${name}En`]: optionalText(max),
  [`${name}Ru`]: optionalText(max),
}) as unknown as Record<`${K}Ka` | `${K}En` | `${K}Ru`, z.ZodType<string | null>>;

/** A built-in photo of the website (client/data/images.ts), named by its key. */
const imageKey = z.string().regex(/^[a-z0-9-]{1,60}$/, "invalid_image_key");

/** An optional link: empty means none. */
const optionalHref = href.nullish().transform((v) => v || null);

const featureBody = z
  .strictObject({
    style: blockStyleInput.optional(),
    type: z.literal("feature"),
    imageSide: z.enum(["left", "right"]),
    mediaId: z.uuid().nullish(),
    imageKey: imageKey.nullish(),
    ...lang("imageAlt", 200),
    ...lang("eyebrow", 80),
    ...lang("title", 150, true),
    docKa: richTextDoc,
    docEn: richTextDoc.nullish(),
    docRu: richTextDoc.nullish(),
    ...lang("quote", 400),
    ...lang("quoteSource", 120),
    // "teaser" = Home's About part, with its pillars, figures and a link to the About page.
    look: z.enum(["story", "teaser"]).default("story"),
    points: z.array(z.strictObject({ ...lang("title", 120, true), ...lang("body", 400, true) })).max(6).default([]),
    stats: z.array(z.strictObject({ ...lang("value", 20, true), ...lang("label", 80, true) })).max(6).default([]),
    ...lang("linkLabel", 60),
    linkHref: optionalHref,
  })
  .refine((b) => !(b.mediaId && b.imageKey), { path: ["imageKey"], message: "one_photo_only" })
  .refine((b) => !b.linkLabelKa === !b.linkHref, { path: ["linkHref"], message: "button_needs_label_and_link" });

// ─── Home (2026-11-28) ──────────────────────────────────────────────────────

/**
 * The website's own photos behind the home page opening (client/lib/hero-photos.ts), shown while
 * the admin has chosen none, and choosable one by one beside uploaded photos.
 */
export const HERO_PHOTO_KEYS = ["mockup-villa", "mockup-pool", "mockup-terrace"] as const;
export const HERO_PHOTOS_MAX = 10;
const heroPhoto = z.union([z.strictObject({ mediaId: z.uuid() }), z.strictObject({ imageKey: z.enum(HERO_PHOTO_KEYS) })]);
type HeroPhoto = z.output<typeof heroPhoto>;

/** The opening's gold line until an admin writes another (client/lib/hero-photos.ts has the same). */
export const HERO_TAGLINE = "BUILT TO LAST";
// Not optionalText: a line that was left out must stay left out, so it differs from an emptied one.
const taglineText = z.string().trim().max(60).nullish();
const heroTagline = { taglineKa: taglineText, taglineEn: taglineText, taglineRu: taglineText };

/** The gold line's three texts as they show: the brand's tagline when the section has none stored. */
function heroTaglineOf(data: BlockData): { taglineKa: string; taglineEn: string; taglineRu: string } {
  const texts = [data.taglineKa, data.taglineEn, data.taglineRu];
  const [ka, en, ru] = texts.every((v) => typeof v !== "string") ? texts.map(() => HERO_TAGLINE) : texts.map((v) => (typeof v === "string" ? v : ""));
  return { taglineKa: ka!, taglineEn: en!, taglineRu: ru! };
}

/** Home's fixed top part; the page rules (pages.routes.ts) keep it first on Home and off every other page. */
const heroBody = z
  .strictObject({
    style: blockStyleInput.optional(),
    type: z.literal("hero"),
    /**
     * The big gold line. Left out (sections saved before it could be edited) = the brand's tagline,
     * HERO_TAGLINE; saved empty = no line.
     */
    ...heroTagline,
    ...lang("title", 200, true),
    ...lang("lead", 400),
    ...lang("primaryLabel", 40),
    primaryHref: optionalHref,
    ...lang("secondaryLabel", 40),
    secondaryHref: optionalHref,
    facts: z.array(z.strictObject({ ...lang("label", 60, true), ...lang("value", 40, true) })).max(4).default([]),
    /** Older editors: uploaded photos only, in order. Read as `photos` (below). */
    mediaIds: z.array(z.uuid()).max(HERO_PHOTOS_MAX).optional(),
    /** The photos behind the opening, in order (they crossfade): uploaded ones and built-in ones mixed. */
    photos: z.array(heroPhoto).max(HERO_PHOTOS_MAX).optional(),
  })
  .refine((b) => !b.primaryLabelKa === !b.primaryHref, { path: ["primaryHref"], message: "button_needs_label_and_link" })
  .refine((b) => !b.secondaryLabelKa === !b.secondaryHref, { path: ["secondaryHref"], message: "button_needs_label_and_link" })
  // One list from here on: `photos` when sent, else the older `mediaIds`. None = the built-in three.
  .transform(({ mediaIds, photos, ...rest }) => ({ ...rest, photos: photos ?? (mediaIds ?? []).map((mediaId) => ({ mediaId })) }));

const servicesOverviewBody = z
  .strictObject({
    style: blockStyleInput.optional(),
    type: z.literal("servicesOverview"),
    ...lang("eyebrow", 80),
    ...lang("title", 150, true),
    ...lang("lead", 400),
    ...lang("linkLabel", 60),
    mediaId: z.uuid().nullish(),
    imageKey: imageKey.nullish(),
    ...lang("imageAlt", 200),
  })
  .refine((b) => !(b.mediaId && b.imageKey), { path: ["imageKey"], message: "one_photo_only" });

// Live sections of Home: their items come from the admin lists (slides, projects, testimonials, reviews).
const sliderBody = z.strictObject({ type: z.literal("slider") });
const featuredProjectsBody = z.strictObject({ type: z.literal("featuredProjects"), ...lang("eyebrow", 80), ...lang("title", 150, true) });
const testimonialsBody = z.strictObject({ type: z.literal("testimonials"), ...lang("eyebrow", 80) });
const reviewsBody = z.strictObject({ type: z.literal("reviews"), ...lang("title", 150, true) });

const pointsBody = z.strictObject({
  type: z.literal("points"),
  ...lang("eyebrow", 80),
  ...lang("title", 150, true),
  ...lang("lead", 400),
  ...lang("note", 300),
  layout: z.enum(["side", "stacked"]),
  look: z.enum(["tiles", "ruled", "cards"]),
  items: z.array(z.strictObject({ ...lang("title", 120, true), ...lang("body", 600, true), ...lang("extra", 160) })).min(1).max(12),
});

const statsBody = z.strictObject({
  type: z.literal("stats"),
  ...lang("label", 80),
  items: z.array(z.strictObject({ ...lang("value", 20, true), ...lang("label", 80, true), ...lang("note", 200) })).min(1).max(8),
});

const stepsBody = z.strictObject({
  type: z.literal("steps"),
  ...lang("eyebrow", 80),
  ...lang("title", 150, true),
  marker: z.enum(["number", "label"]),
  items: z.array(z.strictObject({ ...lang("label", 20), ...lang("title", 120, true), ...lang("body", 600) })).min(1).max(12),
});

const faqBody = z.strictObject({
  type: z.literal("faq"),
  ...lang("title", 150, true),
  items: z.array(z.strictObject({ ...lang("q", 200, true), ...lang("a", 2000, true) })).min(1).max(30),
});

// Live sections: their items come from the admin's own lists (team members, services).
const teamBody = z.strictObject({ type: z.literal("team"), ...lang("eyebrow", 80), ...lang("title", 150, true) });
const servicesListBody = z.strictObject({ type: z.literal("servicesList") });

// Live sections of Projects and Contact: the project list, and the contact cards, map and request line.
const projectsExplorerBody = z.strictObject({ type: z.literal("projectsExplorer") });

/**
 * What a contact card shows: one of the details in Admin › Settings, or the admin's own text.
 * On a card from Settings, every empty field (title, text, link) shows what Settings has.
 */
export const CONTACT_CARD_SOURCES = ["phone", "email", "address", "hours", "social", "custom"] as const;
export const CONTACT_CARD_ICONS = ["phone", "email", "address", "hours", "social", "message", "person", "building", "calendar", "globe", "info"] as const;
export const CONTACT_CARDS_MAX = 12;
const contactCard = z
  .strictObject({
    source: z.enum(CONTACT_CARD_SOURCES),
    icon: z.enum(CONTACT_CARD_ICONS),
    ...lang("title", 80),
    ...lang("text", 300),
    linkHref: optionalHref,
  })
  .refine((c) => c.source !== "custom" || !!c.titleKa, { path: ["titleKa"], message: "required" });
const contactBody = z.strictObject({
  type: z.literal("contact"),
  ...lang("detailsLabel", 80),
  ...lang("formTitle", 150, true),
  /** Left out (sections saved before the cards could be edited) = one card per detail in Settings. */
  cards: z.array(contactCard).max(CONTACT_CARDS_MAX).optional(),
  /** Left out = shown. */
  showMap: z.boolean().optional(),
  showRequest: z.boolean().optional(),
});

const withStyle = { style: blockStyleInput.optional() };

export const blockInput = z.discriminatedUnion("type", [
  headingBody.extend(withStyle),
  textBody.extend(withStyle),
  imageBody.extend(withStyle),
  z
    .strictObject({
      style: blockStyleInput.optional(),
      type: z.literal("banner"),
      mediaId: z.uuid(),
      titleKa: requiredText(120),
      titleEn: optionalText(120),
      titleRu: optionalText(120),
      textKa: optionalText(300),
      textEn: optionalText(300),
      textRu: optionalText(300),
      buttonLabelKa: optionalText(40),
      buttonLabelEn: optionalText(40),
      buttonLabelRu: optionalText(40),
      buttonHref: href.nullish().transform((v) => v || null),
    })
    .refine((b) => !b.buttonLabelKa === !b.buttonHref, { path: ["buttonHref"], message: "button_needs_label_and_link" }),
  z.strictObject({ style: blockStyleInput.optional(), type: z.literal("gallery"), mediaIds: z.array(z.uuid()).min(2).max(30) }),
  z.strictObject({
    style: blockStyleInput.optional(),
    type: z.literal("textImage"),
    mediaId: z.uuid(),
    imageSide: z.enum(["left", "right"]),
    titleKa: optionalText(120),
    titleEn: optionalText(120),
    titleRu: optionalText(120),
    docKa: richTextDoc,
    docEn: richTextDoc.nullish(),
    docRu: richTextDoc.nullish(),
  }),
  z.strictObject({
    style: blockStyleInput.optional(),
    type: z.literal("cards"),
    titleKa: optionalText(120),
    titleEn: optionalText(120),
    titleRu: optionalText(120),
    items: z.array(card).min(1).max(12),
  }),
  buttonBody.extend(withStyle),
  listBody.extend(withStyle),
  quoteBody.extend(withStyle),
  dividerBody.extend(withStyle),
  videoBody.extend(withStyle),
  embedBody.extend(withStyle),
  columnsBody.extend(withStyle),
  featureBody,
  pointsBody.extend(withStyle),
  statsBody.extend(withStyle),
  stepsBody.extend(withStyle),
  faqBody.extend(withStyle),
  teamBody.extend(withStyle),
  servicesListBody.extend(withStyle),
  heroBody,
  sliderBody.extend(withStyle),
  servicesOverviewBody,
  featuredProjectsBody.extend(withStyle),
  testimonialsBody.extend(withStyle),
  reviewsBody.extend(withStyle),
  projectsExplorerBody.extend(withStyle),
  contactBody.extend(withStyle),
]);

export type BlockInput = z.output<typeof blockInput>;
export type BlockData = Record<string, unknown>;

/** The photos of a section, in order. For cards, position = card index (cards without a photo have none). */
export function mediaOf(block: BlockInput): { mediaId: string; position: number }[] {
  switch (block.type) {
    case "image":
    case "banner":
    case "textImage":
      return [{ mediaId: block.mediaId, position: 0 }];
    case "gallery":
      return block.mediaIds.map((mediaId, position) => ({ mediaId, position }));
    case "hero":
      // An uploaded photo is stored at its place in the list; built-in ones are kept in `data`.
      return block.photos.flatMap((photo, position) => ("mediaId" in photo ? [{ mediaId: photo.mediaId, position }] : []));
    case "cards":
      return block.items.flatMap((item, position) => (item.mediaId ? [{ mediaId: item.mediaId, position }] : []));
    case "feature":
    case "servicesOverview":
      return block.mediaId ? [{ mediaId: block.mediaId, position: 0 }] : [];
    case "columns":
      return block.columns.flatMap((column, c) =>
        column.items.flatMap((item, i) => (item.type === "image" ? [{ mediaId: item.mediaId, position: elementPosition(c, i) }] : [])),
      );
    default:
      return [];
  }
}

/** A column element as stored: no photo id (it is in content_block_media), missing translations as null. */
function elementData(item: Element): BlockData {
  const rest: BlockData = { ...item };
  delete rest.mediaId;
  if (item.type === "text") {
    rest.docEn = item.docEn ?? null;
    rest.docRu = item.docRu ?? null;
  }
  return rest;
}

export const imageIdsOf = (blocks: BlockInput[]) => blocks.flatMap((b) => mediaOf(b).map((m) => m.mediaId));

/** content_blocks.data: everything but the photo ids. */
export function dataOf(block: BlockInput): BlockData {
  const rest: BlockData = { ...block };
  delete rest.type;
  delete rest.mediaId;
  delete rest.mediaIds;
  if (block.type === "text" || block.type === "textImage" || block.type === "feature") {
    rest.docEn = block.docEn ?? null;
    rest.docRu = block.docRu ?? null;
  }
  if (block.type === "cards") rest.items = block.items.map(({ mediaId: _m, ...item }) => item);
  if (block.type === "hero") {
    delete rest.photos;
    // Each place in the list: a built-in photo's key, or null where an uploaded photo sits. Kept only
    // when a built-in photo is used: uploaded photos alone are stored as before (in their order).
    const keys = block.photos.map((photo) => ("imageKey" in photo ? photo.imageKey : null));
    if (keys.some((key) => key !== null)) rest.photoKeys = keys;
  }
  if (block.type === "columns") rest.columns = block.columns.map((column) => ({ items: column.items.map(elementData) }));
  return rest;
}

export async function writeBlocks(tx: Prisma.TransactionClient, owner: { pageId: string }, blocks: BlockInput[]) {
  await tx.contentBlock.deleteMany({ where: owner });
  for (const [position, block] of blocks.entries()) {
    const media = mediaOf(block);
    await tx.contentBlock.create({
      data: {
        ...owner,
        position,
        type: block.type as BlockType,
        data: dataOf(block) as Prisma.InputJsonValue,
        ...(media.length ? { media: { create: media } } : {}),
      },
    });
  }
}

export const blocksInclude = {
  orderBy: { position: "asc" },
  include: { media: { orderBy: { position: "asc" }, include: { media: true } } },
} satisfies Prisma.Page$blocksArgs;

export type BlockRow = Prisma.ContentBlockGetPayload<{ include: typeof blocksInclude.include }>;
type MediaRow = BlockRow["media"][number]["media"];

const mediaAt = (block: BlockRow, position: number): MediaRow | undefined =>
  block.media.find((m) => m.position === position)?.media;

/** For the admin editor: the stored fields in both languages, plus photo ids and previews. */
export function toAdminBlock(block: BlockRow, config: Config): BlockData & { id: string } {
  return { id: block.id, ...assembled(block, (m) => toImage(m, config)) };
}

/**
 * A stored section put back together as the editor sends it: its fields, its photo ids and the full
 * look, without id or previews. Page history snapshots are built from it (versions.ts).
 */
export function storedBlock(block: BlockRow): BlockData {
  return assembled(block);
}

/** The stored fields with the photo ids put back in; `preview` adds each photo's preview next to its id. */
function assembled(block: BlockRow, preview?: (m: MediaRow) => unknown): BlockData {
  const data = block.data as BlockData;
  const img = (key: string, m: MediaRow | undefined): BlockData => (preview ? { [key]: m ? preview(m) : null } : {});
  const base = { type: block.type, ...data, style: blockStyle(data.style) };
  switch (block.type) {
    case "image":
    case "banner":
    case "textImage":
    case "servicesOverview": {
      const m = mediaAt(block, 0);
      return { ...base, mediaId: m?.id ?? null, ...img("image", m) };
    }
    case "feature": {
      const m = mediaAt(block, 0);
      // Feature sections saved before the teaser look have none of its fields.
      return { look: "story", points: [], stats: [], ...base, mediaId: m?.id ?? null, ...img("image", m) };
    }
    case "gallery":
      return {
        ...base,
        mediaIds: block.media.map((m) => m.media.id),
        ...(preview ? { images: block.media.map((m) => preview(m.media)) } : {}),
      };
    case "hero": {
      const { photoKeys: _keys, ...rest } = base as BlockData;
      const slots = heroSlots(block);
      return {
        ...rest,
        photos: slots.map((slot): HeroPhoto => ("imageKey" in slot ? { imageKey: slot.imageKey } : { mediaId: slot.media.id })),
        // A built-in photo's preview is drawn by the editor from its key.
        ...(preview ? { images: slots.map((slot) => ("imageKey" in slot ? { builtIn: slot.imageKey } : preview(slot.media))) } : {}),
      };
    }
    case "cards": {
      const items = (data.items as BlockData[] | undefined) ?? [];
      return {
        ...base,
        items: items.map((item, i) => {
          const m = mediaAt(block, i);
          return { ...item, mediaId: m?.id ?? null, ...img("image", m) };
        }),
      };
    }
    case "columns": {
      const columns = (data.columns as { items: BlockData[] }[] | undefined) ?? [];
      return {
        ...base,
        columns: columns.map((column, c) => ({
          items: column.items.map((item, i) => {
            if (item.type !== "image") return item;
            const m = mediaAt(block, elementPosition(c, i));
            return { ...item, mediaId: m?.id ?? null, ...img("image", m) };
          }),
        })),
      };
    }
    default:
      return base;
  }
}

type HeroSlot = { imageKey: (typeof HERO_PHOTO_KEYS)[number] } | { media: MediaRow };
const isHeroKey = (value: unknown): value is (typeof HERO_PHOTO_KEYS)[number] => HERO_PHOTO_KEYS.includes(value as never);

/**
 * The opening's photos in order. `photoKeys` holds a built-in photo's key at its place (null where
 * an uploaded photo sits); sections saved before it have uploaded photos only.
 */
function heroSlots(block: BlockRow): HeroSlot[] {
  const keys = (block.data as BlockData).photoKeys;
  if (!Array.isArray(keys)) return block.media.map((m) => ({ media: m.media }));
  return keys.flatMap((key, position): HeroSlot[] => {
    if (isHeroKey(key)) return [{ imageKey: key }];
    const media = mediaAt(block, position);
    return media ? [{ media }] : [];
  });
}

/** For the website: one language (Russian → English → Georgian fallback). Hidden and broken sections are dropped. */
export function toPublicBlock(block: BlockRow, config: Config, locale: Locale) {
  const style = blockStyle((block.data as BlockData).style);
  if (style.hidden) return null;
  const out = publicContent(block, config, locale);
  return out ? { ...out, style } : null;
}

type PublicImage = ReturnType<typeof toImage>;

function publicContent(block: BlockRow, config: Config, locale: Locale) {
  const imageAt = (position: number) => {
    const m = mediaAt(block, position);
    return m ? toImage(m, config, locale) : null;
  };
  const gallery = () =>
    block.type === "hero"
      ? heroSlots(block).map((slot) => ("imageKey" in slot ? { imageKey: slot.imageKey } : toImage(slot.media, config, locale)))
      : block.media.map((m) => toImage(m.media, config, locale));
  const body = publicBody(block.type, block.data as BlockData, imageAt, locale, gallery);
  return body && { id: block.id, type: block.type, ...body };
}

/**
 * The website fields of one section (or one element inside columns) in one language, without its
 * id and look; null when it has nothing to show. `imageAt` gives the photo stored at a position.
 */
export function publicBody(
  type: string,
  data: BlockData,
  imageAt: (position: number) => PublicImage | null,
  locale: Locale,
  gallery: () => (PublicImage | { imageKey: string })[] = () => [],
): BlockData | null {
  const t = (ka: unknown, en: unknown, ru: unknown) =>
    pick(String(ka ?? ""), (en as string | null) ?? null, (ru as string | null) ?? null, locale);
  const doc = (ka: unknown, en: unknown, ru: unknown) => pickDoc(ka, en, ru, locale);
  const image = imageAt(0);
  const rows = (key: string) => (data[key] as BlockData[] | undefined) ?? [];
  // Stored links were checked on save; checked again so nothing unsafe ever reaches a page.
  const link = (href: unknown, label: { ka: unknown; en: unknown; ru: unknown }) =>
    typeof href === "string" && SAFE_HREF.test(href) ? { label: t(label.ka, label.en, label.ru), href } : null;
  switch (type) {
    case "heading":
      return { level: data.level, text: t(data.textKa, data.textEn, data.textRu) };
    case "text":
      return { doc: doc(data.docKa, data.docEn, data.docRu) };
    case "image":
      return image && { image, caption: t(data.captionKa, data.captionEn, data.captionRu) };
    case "banner":
      return (
        image && {
          image,
          title: t(data.titleKa, data.titleEn, data.titleRu),
          text: t(data.textKa, data.textEn, data.textRu),
          button: data.buttonHref ? { label: t(data.buttonLabelKa, data.buttonLabelEn, data.buttonLabelRu), href: data.buttonHref } : null,
        }
      );
    case "gallery":
      return { images: gallery() };
    case "textImage":
      return (
        image && {
          image,
          imageSide: data.imageSide,
          title: t(data.titleKa, data.titleEn, data.titleRu),
          doc: doc(data.docKa, data.docEn, data.docRu),
        }
      );
    case "cards":
      return {
        title: t(data.titleKa, data.titleEn, data.titleRu),
        items: rows("items").map((item, i) => ({
          title: t(item.titleKa, item.titleEn, item.titleRu),
          text: t(item.textKa, item.textEn, item.textRu),
          image: imageAt(i),
        })),
      };
    case "button": {
      // Stored links were checked on save; checked again so nothing unsafe ever reaches a page.
      const items = rows("items")
        .filter((item) => typeof item.href === "string" && SAFE_HREF.test(item.href))
        .map((item) => ({ label: t(item.labelKa, item.labelEn, item.labelRu), href: item.href, look: item.look ?? "primary", newTab: item.newTab === true }));
      return items.length ? { items } : null;
    }
    case "list":
      return { ordered: data.ordered === true, items: rows("items").map((item) => t(item.textKa, item.textEn, item.textRu)) };
    case "quote":
      return { text: t(data.textKa, data.textEn, data.textRu), source: t(data.sourceKa, data.sourceEn, data.sourceRu) };
    case "divider":
      return { variant: data.variant, size: data.size };
    case "video": {
      const video = typeof data.url === "string" ? parseVideoUrl(data.url) : null;
      return video && { src: videoEmbedSrc(video), caption: t(data.captionKa, data.captionEn, data.captionRu) };
    }
    case "embed": {
      const src = typeof data.url === "string" ? embedSrc(data.url) : null;
      return src ? { src, title: t(data.titleKa, data.titleEn, data.titleRu), height: data.height } : null;
    }
    case "feature": {
      const photo = imageAt(0);
      return {
        imageSide: data.imageSide,
        image: photo,
        // A built-in photo is used only when no uploaded one is set.
        imageKey: photo ? null : ((data.imageKey as string | null | undefined) ?? null),
        imageAlt: t(data.imageAltKa, data.imageAltEn, data.imageAltRu),
        eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu),
        title: t(data.titleKa, data.titleEn, data.titleRu),
        doc: doc(data.docKa, data.docEn, data.docRu),
        quote: t(data.quoteKa, data.quoteEn, data.quoteRu),
        quoteSource: t(data.quoteSourceKa, data.quoteSourceEn, data.quoteSourceRu),
        look: data.look === "teaser" ? "teaser" : "story",
        points: rows("points").map((i) => ({ title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu) })),
        stats: rows("stats").map((i) => ({ value: t(i.valueKa, i.valueEn, i.valueRu), label: t(i.labelKa, i.labelEn, i.labelRu) })),
        link: link(data.linkHref, { ka: data.linkLabelKa, en: data.linkLabelEn, ru: data.linkLabelRu }),
      };
    }
    case "hero": {
      const tagline = heroTaglineOf(data);
      return {
        tagline: t(tagline.taglineKa, tagline.taglineEn, tagline.taglineRu),
        title: t(data.titleKa, data.titleEn, data.titleRu),
        lead: t(data.leadKa, data.leadEn, data.leadRu),
        primary: link(data.primaryHref, { ka: data.primaryLabelKa, en: data.primaryLabelEn, ru: data.primaryLabelRu }),
        secondary: link(data.secondaryHref, { ka: data.secondaryLabelKa, en: data.secondaryLabelEn, ru: data.secondaryLabelRu }),
        facts: rows("facts").map((i) => ({ label: t(i.labelKa, i.labelEn, i.labelRu), value: t(i.valueKa, i.valueEn, i.valueRu) })),
        photos: gallery(),
      };
    }
    case "slider":
      return {};
    case "servicesOverview": {
      const photo = imageAt(0);
      return {
        eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu),
        title: t(data.titleKa, data.titleEn, data.titleRu),
        lead: t(data.leadKa, data.leadEn, data.leadRu),
        linkLabel: t(data.linkLabelKa, data.linkLabelEn, data.linkLabelRu),
        image: photo,
        imageKey: photo ? null : ((data.imageKey as string | null | undefined) ?? null),
        imageAlt: t(data.imageAltKa, data.imageAltEn, data.imageAltRu),
      };
    }
    case "featuredProjects":
      return { eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu), title: t(data.titleKa, data.titleEn, data.titleRu) };
    case "testimonials":
      return { eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu) };
    case "reviews":
      return { title: t(data.titleKa, data.titleEn, data.titleRu) };
    case "points":
      return {
        eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu),
        title: t(data.titleKa, data.titleEn, data.titleRu),
        lead: t(data.leadKa, data.leadEn, data.leadRu),
        note: t(data.noteKa, data.noteEn, data.noteRu),
        layout: data.layout,
        look: data.look,
        items: rows("items").map((i) => ({ title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu), extra: t(i.extraKa, i.extraEn, i.extraRu) })),
      };
    case "stats":
      return {
        label: t(data.labelKa, data.labelEn, data.labelRu),
        items: rows("items").map((i) => ({ value: t(i.valueKa, i.valueEn, i.valueRu), label: t(i.labelKa, i.labelEn, i.labelRu), note: t(i.noteKa, i.noteEn, i.noteRu) })),
      };
    case "steps":
      return {
        eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu),
        title: t(data.titleKa, data.titleEn, data.titleRu),
        marker: data.marker,
        items: rows("items").map((i) => ({ label: t(i.labelKa, i.labelEn, i.labelRu), title: t(i.titleKa, i.titleEn, i.titleRu), body: t(i.bodyKa, i.bodyEn, i.bodyRu) })),
      };
    case "faq":
      return { title: t(data.titleKa, data.titleEn, data.titleRu), items: rows("items").map((i) => ({ q: t(i.qKa, i.qEn, i.qRu), a: t(i.aKa, i.aEn, i.aRu) })) };
    case "team":
      return { eyebrow: t(data.eyebrowKa, data.eyebrowEn, data.eyebrowRu), title: t(data.titleKa, data.titleEn, data.titleRu) };
    case "servicesList":
    case "projectsExplorer":
      return {};
    case "contact":
      return {
        detailsLabel: t(data.detailsLabelKa, data.detailsLabelEn, data.detailsLabelRu),
        formTitle: t(data.formTitleKa, data.formTitleEn, data.formTitleRu),
        // null = one card per detail in Settings (the website draws those itself).
        cards: Array.isArray(data.cards)
          ? rows("cards").map((c) => ({
              source: c.source,
              icon: c.icon,
              title: t(c.titleKa, c.titleEn, c.titleRu),
              text: t(c.textKa, c.textEn, c.textRu),
              href: typeof c.linkHref === "string" && SAFE_HREF.test(c.linkHref) ? c.linkHref : null,
            }))
          : null,
        showMap: data.showMap !== false,
        showRequest: data.showRequest !== false,
      };
    case "columns": {
      const columns = ((data.columns as { items: BlockData[] }[] | undefined) ?? []).map((column, c) => ({
        items: column.items.flatMap((item, i) => {
          const type = String(item.type);
          // Elements are simple types only; a stored "columns" inside columns is never shown.
          if (type === "columns") return [];
          const body = publicBody(type, item, (p) => imageAt(elementPosition(c, i) + p), locale);
          return body ? [{ type, ...body }] : [];
        }),
      }));
      return columns.some((column) => column.items.length) ? { columns } : null;
    }
    default:
      return null;
  }
}
