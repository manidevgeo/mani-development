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
const element = z.discriminatedUnion("type", [headingBody, textBody, imageBody, buttonBody, listBody]);
const columnsBody = z.strictObject({
  type: z.literal("columns"),
  columns: z
    .array(z.strictObject({ items: z.array(element).max(8) }))
    .min(2)
    .max(3),
});
type Element = z.output<typeof element>;

/** A column photo's place in content_block_media: column 1, item 3 → 103. */
const elementPosition = (column: number, item: number) => column * 100 + item;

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
]);

export type BlockInput = z.output<typeof blockInput>;
type BlockData = Record<string, unknown>;

/** The photos of a section, in order. For cards, position = card index (cards without a photo have none). */
function mediaOf(block: BlockInput): { mediaId: string; position: number }[] {
  switch (block.type) {
    case "image":
    case "banner":
    case "textImage":
      return [{ mediaId: block.mediaId, position: 0 }];
    case "gallery":
      return block.mediaIds.map((mediaId, position) => ({ mediaId, position }));
    case "cards":
      return block.items.flatMap((item, position) => (item.mediaId ? [{ mediaId: item.mediaId, position }] : []));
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
function dataOf(block: BlockInput): BlockData {
  const rest: BlockData = { ...block };
  delete rest.type;
  delete rest.mediaId;
  delete rest.mediaIds;
  if (block.type === "text" || block.type === "textImage") {
    rest.docEn = block.docEn ?? null;
    rest.docRu = block.docRu ?? null;
  }
  if (block.type === "cards") rest.items = block.items.map(({ mediaId: _m, ...item }) => item);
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

type BlockRow = Prisma.ContentBlockGetPayload<{ include: typeof blocksInclude.include }>;
type MediaRow = BlockRow["media"][number]["media"];

const mediaAt = (block: BlockRow, position: number): MediaRow | undefined =>
  block.media.find((m) => m.position === position)?.media;

/** For the admin editor: the stored fields in both languages, plus photo ids and previews. */
export function toAdminBlock(block: BlockRow, config: Config) {
  const data = block.data as BlockData;
  const img = (m: MediaRow | undefined) => (m ? toImage(m, config) : null);
  const base = { id: block.id, type: block.type, ...data, style: blockStyle(data.style) };
  switch (block.type) {
    case "image":
    case "banner":
    case "textImage": {
      const m = mediaAt(block, 0);
      return { ...base, mediaId: m?.id ?? null, image: img(m) };
    }
    case "gallery":
      return { ...base, mediaIds: block.media.map((m) => m.media.id), images: block.media.map((m) => toImage(m.media, config)) };
    case "cards": {
      const items = (data.items as BlockData[] | undefined) ?? [];
      return {
        ...base,
        items: items.map((item, i) => {
          const m = mediaAt(block, i);
          return { ...item, mediaId: m?.id ?? null, image: img(m) };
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
            return { ...item, mediaId: m?.id ?? null, image: img(m) };
          }),
        })),
      };
    }
    default:
      return base;
  }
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
  const gallery = () => block.media.map((m) => toImage(m.media, config, locale));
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
  gallery: () => PublicImage[] = () => [],
): BlockData | null {
  const t = (ka: unknown, en: unknown, ru: unknown) =>
    pick(String(ka ?? ""), (en as string | null) ?? null, (ru as string | null) ?? null, locale);
  const doc = (ka: unknown, en: unknown, ru: unknown) => pickDoc(ka, en, ru, locale);
  const image = imageAt(0);
  const rows = (key: string) => (data[key] as BlockData[] | undefined) ?? [];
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
