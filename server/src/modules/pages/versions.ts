import { randomUUID } from "node:crypto";
import { fillIconPhotos, iconPhotoIds } from "../content/icon-photos.js";
import { isDeepStrictEqual } from "node:util";
import type { Logger } from "pino";
import type { Config } from "../../config/env.js";
import type { MediaAsset, Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { systemClock, type Clock } from "../../lib/clock.js";
import { AppError } from "../../lib/errors.js";
import { adminSeo, seoInput, type SeoInput } from "../content/seo.js";
import { blockStyle, pageStyle } from "../content/style.js";
import { toImage } from "../media/media.serialize.js";
import { blockInput, blocksInclude, dataOf, mediaOf, storedBlock, toAdminBlock, type BlockData, type BlockRow } from "./blocks.js";

/**
 * Page version history (docs/DATABASE_DESIGN.md §3.13, docs/API_CONTRACTS.md §8.9). After every
 * committed save the page's canonical snapshot is kept as a page_versions row; the 20 newest per
 * page stay. An admin can load one back into an editor; only Save publishes it.
 */

/** How a page is read wherever it is shown or snapshotted: sections with their photos, and the share image. */
export const withBlocks = { blocks: blocksInclude, ogImage: true } satisfies Prisma.PageInclude;
export type PageRow = Prisma.PageGetPayload<{ include: typeof withBlocks }>;

/** The snapshot envelope version. A change to the envelope bumps it; the loader keeps reading older ones. */
export const SNAPSHOT_FORMAT = 1;
/** Entries kept per page. */
export const KEEP_VERSIONS = 20;

const TEXT_FIELDS = [
  "titleKa",
  "titleEn",
  "titleRu",
  "introKa",
  "introEn",
  "introRu",
  "eyebrowKa",
  "eyebrowEn",
  "eyebrowRu",
  "headlineKa",
  "headlineEn",
  "headlineRu",
] as const;

type TextField = (typeof TEXT_FIELDS)[number];
export type PageTexts = { titleKa: string; introKa: string } & Record<Exclude<TextField, "titleKa" | "introKa">, string | null>;

/** What a version holds (restore-rules.md §1). Menu, slug, published state and times never enter it. */
export type Snapshot = {
  format: typeof SNAPSHOT_FORMAT;
  page: PageTexts;
  style: ReturnType<typeof pageStyle>;
  seo: SeoInput;
  blocks: BlockData[];
  /** Every photo the version names (share image included) → its file name at save time. */
  media: Record<string, string>;
};

/** JSON as PostgreSQL's jsonb keeps it: no undefined values. */
const asJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Empty optional fields mean the same whether stored as null or left out (a migration may leave
 * them out, the editors send null). The canonical form leaves them out, at the section's top level
 * and in column elements; the look is filled in separately and rich-text documents are untouched.
 */
function withoutNulls(block: BlockData): BlockData {
  const out: BlockData = {};
  for (const [key, value] of Object.entries(block)) if (value !== null) out[key] = value;
  if (out.type === "columns" && Array.isArray(out.columns)) {
    out.columns = (out.columns as { items?: unknown }[]).map((column) => ({
      ...column,
      items: Array.isArray(column.items)
        ? column.items.map((item) => (item && typeof item === "object" ? withoutNulls(item as BlockData) : item))
        : column.items,
    }));
  }
  return out;
}

/** One stored section in canonical form. A section the current rules refuse is kept as stored, so it can be reported on load. */
function canonicalBlock(row: BlockRow): BlockData {
  const stored = storedBlock(row);
  const parsed = blockInput.safeParse(stored);
  const block = heroAsBefore(withoutNulls(parsed.success ? (parsed.data as BlockData) : stored));
  return { ...block, style: blockStyle(block.style) };
}

/**
 * An opening with uploaded photos only, in the shape snapshots had before built-in photos could be
 * listed (`mediaIds`), so versions saved earlier still compare equal to the same page now.
 */
function heroAsBefore(block: BlockData): BlockData {
  if (block.type !== "hero" || !Array.isArray(block.photos)) return block;
  const photos = block.photos as Record<string, unknown>[];
  if (!photos.every((photo) => typeof photo.mediaId === "string")) return block;
  const { photos: _photos, ...rest } = block;
  return { ...rest, mediaIds: photos.map((photo) => photo.mediaId) };
}

/** The page's canonical snapshot (architecture AD-2). Every "same page" check compares these. */
export function snapshotOf(row: PageRow): Snapshot {
  const media: Record<string, string> = {};
  for (const block of row.blocks) for (const m of block.media) media[m.media.id] = m.media.filename;
  if (row.ogImage) media[row.ogImage.id] = row.ogImage.filename;
  else if (row.ogImageId) media[row.ogImageId] = "";
  return asJson({
    format: SNAPSHOT_FORMAT,
    page: Object.fromEntries(TEXT_FIELDS.map((key) => [key, row[key]])) as PageTexts,
    style: pageStyle(row.style),
    seo: seoInput.parse(adminSeo(row)),
    blocks: row.blocks.map(canonicalBlock),
    media,
  });
}

/** Deep equality of two snapshots (or a stored one and a fresh one), ignoring key order. */
export const sameSnapshot = (a: unknown, b: unknown) => isDeepStrictEqual(asJson(a), asJson(b));

// ─── Loading a version ──────────────────────────────────────────────────────

export type ReadyImages = (ids: string[]) => Promise<MediaAsset[]>;

export type RestoreNotice = {
  missingMedia: { id: string; filename: string }[];
  omitted: { position: number; type: string; reason: "missing_media" | "invalid" }[];
  trimmed: { position: number; type: string }[];
};

const isObject = (value: unknown): value is BlockData => typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const SINGLE_PHOTO = new Set(["image", "banner", "textImage", "feature", "servicesOverview"]);

/** Every photo id a stored section names, read defensively (the section may no longer be valid). */
function photoIdsOf(block: BlockData): string[] {
  const ids: string[] = [];
  if (SINGLE_PHOTO.has(String(block.type)) && isId(block.mediaId)) ids.push(block.mediaId);
  if ((block.type === "gallery" || block.type === "hero") && Array.isArray(block.mediaIds)) ids.push(...block.mediaIds.filter(isId));
  if (block.type === "hero" && Array.isArray(block.photos)) {
    for (const photo of block.photos) if (isObject(photo) && isId(photo.mediaId)) ids.push(photo.mediaId);
  }
  if (block.type === "cards" && Array.isArray(block.items)) {
    for (const item of block.items) if (isObject(item) && isId(item.mediaId)) ids.push(item.mediaId);
  }
  if (block.type === "columns" && Array.isArray(block.columns)) {
    for (const column of block.columns) {
      if (!isObject(column) || !Array.isArray(column.items)) continue;
      for (const item of column.items) if (isObject(item) && item.type === "image" && isId(item.mediaId)) ids.push(item.mediaId);
    }
  }
  return ids;
}

/**
 * Turns a stored version into what the editors load (architecture AD-8): photos that no longer
 * exist (or aren't READY images) are emptied or dropped per restore-rules.md §2, sections that
 * can't be saved any more are left out, and the notice lists all of it. Loading never fails
 * because of one section; only an unknown snapshot format is refused (422).
 */
export async function loadSnapshot(content: unknown, findReadyImages: ReadyImages, config: Config) {
  if (!isObject(content) || content.format !== SNAPSHOT_FORMAT) {
    throw new AppError(422, "VERSION_UNREADABLE", "This version was saved in a form this site can't read.");
  }
  const page = isObject(content.page) ? content.page : {};
  const names = isObject(content.media) ? content.media : {};
  const stored = Array.isArray(content.blocks) ? content.blocks : [];
  const seoParsed = seoInput.safeParse(isObject(content.seo) ? content.seo : {});
  const seo: SeoInput = seoParsed.success ? seoParsed.data : seoInput.parse({});

  // 1. One lookup of every photo the version names.
  const icons = iconPhotoIds([content.style, stored]);
  const wanted = [...stored.filter(isObject).flatMap(photoIdsOf), ...(seo.ogImageId ? [seo.ogImageId] : []), ...icons];
  const ready = new Map((await findReadyImages([...new Set(wanted)])).map((row) => [row.id, row]));
  const present = (id: unknown) => isId(id) && ready.has(id);

  const missing = new Map<string, string>();
  const noteMissing = (id: unknown) => {
    if (isId(id) && !ready.has(id) && !missing.has(id)) missing.set(id, typeof names[id] === "string" ? (names[id] as string) : "");
  };

  const notice: RestoreNotice = { missingMedia: [], omitted: [], trimmed: [] };
  const survivors: BlockData[] = [];

  stored.forEach((raw, position) => {
    const type = isObject(raw) ? String(raw.type) : "unknown";
    if (!isObject(raw)) {
      notice.omitted.push({ position, type, reason: "invalid" });
      return;
    }
    const block: BlockData = structuredClone(raw);
    let lostPhoto = false;
    let trimmed = false;

    // 2. Missing single photos are emptied.
    if (SINGLE_PHOTO.has(type) && isId(block.mediaId) && !present(block.mediaId)) {
      noteMissing(block.mediaId);
      block.mediaId = null;
      lostPhoto = true;
    }
    if (type === "cards" && Array.isArray(block.items)) {
      block.items = block.items.map((item) => {
        if (!isObject(item) || !isId(item.mediaId) || present(item.mediaId)) return item;
        noteMissing(item.mediaId);
        lostPhoto = true;
        return { ...item, mediaId: null };
      });
    }

    // 3. Missing photos leave galleries, and column photo elements whose photo is missing go.
    if (type === "gallery" && Array.isArray(block.mediaIds)) {
      const kept = block.mediaIds.filter((id) => {
        if (present(id)) return true;
        noteMissing(id);
        return false;
      });
      if (kept.length !== block.mediaIds.length) {
        block.mediaIds = kept;
        lostPhoto = trimmed = true;
      }
    }
    // The home page opening keeps its other photos (built-in ones included); with none it shows the built-in three.
    if (type === "hero") {
      if (Array.isArray(block.mediaIds)) {
        const kept = block.mediaIds.filter((id) => present(id) || (noteMissing(id), false));
        if (kept.length !== block.mediaIds.length) {
          block.mediaIds = kept;
          lostPhoto = trimmed = true;
        }
      }
      if (Array.isArray(block.photos)) {
        const kept = block.photos.filter((photo) => !isObject(photo) || !isId(photo.mediaId) || present(photo.mediaId) || (noteMissing(photo.mediaId), false));
        if (kept.length !== block.photos.length) {
          block.photos = kept;
          lostPhoto = trimmed = true;
        }
      }
    }
    let emptied = false;
    if (type === "columns" && Array.isArray(block.columns)) {
      block.columns = block.columns.map((column) => {
        if (!isObject(column) || !Array.isArray(column.items)) return column;
        const items = column.items.filter((item) => {
          if (!isObject(item) || item.type !== "image" || present(item.mediaId)) return true;
          noteMissing(item.mediaId);
          return false;
        });
        if (items.length !== column.items.length) lostPhoto = trimmed = true;
        return { ...column, items };
      });
      emptied = trimmed && (block.columns as unknown[]).every((column) => isObject(column) && Array.isArray(column.items) && column.items.length === 0);
    }

    // 4. A gallery left with fewer than 2 photos, or columns left with no element, are left out.
    if ((type === "gallery" && trimmed && Array.isArray(block.mediaIds) && block.mediaIds.length < 2) || emptied) {
      notice.omitted.push({ position, type, reason: "missing_media" });
      return;
    }

    // 5. Whatever the current rules refuse is left out too.
    const parsed = blockInput.safeParse(block);
    if (!parsed.success) {
      notice.omitted.push({ position, type, reason: lostPhoto ? "missing_media" : "invalid" });
      return;
    }
    if (trimmed) notice.trimmed.push({ position, type });
    survivors.push(parsed.data as BlockData);
  });

  if (seo.ogImageId && !ready.has(seo.ogImageId)) {
    noteMissing(seo.ogImageId);
    seo.ogImageId = null;
  }
  // A missing photo used as an icon: the design's icon shows again.
  icons.forEach(noteMissing);
  notice.missingMedia = [...missing].map(([id, filename]) => ({ id, filename }));

  // 6. The survivors as the admin page route shows sections (with previews and fresh ids).
  const blocks = survivors.map((block, position) => {
    const id = randomUUID();
    const row = {
      id,
      pageId: null,
      projectId: null,
      position,
      type: block.type,
      data: dataOf(block as never),
      media: mediaOf(block as never).map((m) => ({ blockId: id, mediaId: m.mediaId, position: m.position, media: ready.get(m.mediaId)! })),
    } as unknown as BlockRow;
    return toAdminBlock(row, config);
  });

  const text = (key: TextField) => (typeof page[key] === "string" ? (page[key] as string) : null);
  const ogImage = seo.ogImageId ? ready.get(seo.ogImageId) : undefined;
  return {
    content: fillIconPhotos({
      ...(Object.fromEntries(TEXT_FIELDS.map((key) => [key, text(key)])) as Record<TextField, string | null>),
      titleKa: text("titleKa") ?? "",
      introKa: text("introKa") ?? "",
      style: pageStyle(content.style),
      seo,
      ogImage: ogImage ? toImage(ogImage, config) : null,
      blocks,
    }, [...ready.values()], config),
    notice,
  };
}

// ─── Writing history ────────────────────────────────────────────────────────

/**
 * Takes the page's row lock for the rest of the transaction (architecture AD-4): every
 * transaction that writes page_versions for an existing page starts here. False if there is no page.
 */
export async function lockPage(tx: Prisma.TransactionClient, pageId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "pages" WHERE "id" = ${pageId}::uuid FOR UPDATE`;
  return rows.length > 0;
}

export type RestoreSource = { restoredFrom: "version"; restoredFromAt: Date } | { restoredFrom: "original" | "earlier"; restoredFromAt?: null };

/**
 * Adds an entry and drops the page's entries older than the 20 newest. The only code that picks
 * a `seq`: highest + 1, read under the page lock the caller holds.
 */
export async function writeVersion(
  tx: Prisma.TransactionClient,
  entry: {
    pageId: string;
    kind: "start" | "save";
    content: Snapshot;
    at: Date;
    author?: { id: string; name: string } | null;
    source?: RestoreSource | null;
  },
) {
  const { _max } = await tx.pageVersion.aggregate({ where: { pageId: entry.pageId }, _max: { seq: true } });
  const seq = (_max.seq ?? 0) + 1;
  await tx.pageVersion.create({
    data: {
      pageId: entry.pageId,
      seq,
      kind: entry.kind,
      content: entry.content as unknown as Prisma.InputJsonValue,
      authorId: entry.author?.id ?? null,
      authorName: entry.author?.name.slice(0, 100) ?? null,
      restoredFrom: entry.source?.restoredFrom ?? null,
      restoredFromAt: entry.source?.restoredFromAt ?? null,
      createdAt: entry.at,
    },
  });
  // Gap-safe: everything below the 20th-highest seq goes, however the numbers run.
  const [oldestKept] = await tx.pageVersion.findMany({
    where: { pageId: entry.pageId },
    orderBy: { seq: "desc" },
    skip: KEEP_VERSIONS - 1,
    take: 1,
    select: { seq: true },
  });
  if (oldestKept) await tx.pageVersion.deleteMany({ where: { pageId: entry.pageId, seq: { lt: oldestKept.seq } } });
  return seq;
}

// ─── Showing history ────────────────────────────────────────────────────────

const TBILISI_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tbilisi",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "12 Nov, 14:05" in Tbilisi time: the one time format of this feature (labels and activity lines). */
export const displayTime = (at: Date) => TBILISI_TIME.format(at);

/** The activity line of a save. */
export function saveActivityMessage(titleKa: string, source: RestoreSource | null | undefined) {
  if (!source) return `Page updated: ${titleKa}`;
  const from =
    source.restoredFrom === "version"
      ? displayTime(source.restoredFromAt)
      : source.restoredFrom === "original"
        ? "the original launch version"
        : "an earlier version";
  return `Page restored: ${titleKa} (from ${from})`;
}

type ListRow = { id: string; seq: number; kind: "start" | "save"; createdAt: Date; authorName: string | null; restoredFrom: string | null; restoredFromAt: Date | null };

/** One row of GET /api/admin/pages/:id/versions. */
export function toVersionItem(row: ListRow) {
  const restoredFrom =
    row.restoredFrom === "version" && row.restoredFromAt
      ? { kind: "version" as const, at: row.restoredFromAt.toISOString() }
      : row.restoredFrom === "original" || row.restoredFrom === "earlier"
        ? { kind: row.restoredFrom }
        : null;
  return { id: row.id, seq: row.seq, kind: row.kind, createdAt: row.createdAt.toISOString(), authorName: row.authorName, restoredFrom };
}

// ─── At start-up ────────────────────────────────────────────────────────────

/**
 * Makes sure every page's current state is in its history (architecture AD-6): a page with no
 * entry, or whose newest entry differs from it (changed by a migration, or saved by an older
 * server during a deploy), gets a "start" entry. One transaction per page under its lock; a
 * failure is logged and the rest carry on. Stops starting new pages after `deadline`.
 */
export async function reconcileVersions({
  prisma,
  logger,
  clock = systemClock,
  deadline = Number.POSITIVE_INFINITY,
}: {
  prisma: PrismaClient;
  logger: Logger;
  clock?: Clock;
  deadline?: number;
}) {
  const pages = await prisma.page.findMany({ select: { id: true }, orderBy: { createdAt: "asc" } });
  let added = 0;
  for (const { id } of pages) {
    if (Date.now() > deadline) {
      logger.error({ pageId: id }, "page history check stopped: time limit reached");
      break;
    }
    try {
      const wrote = await prisma.$transaction(async (tx) => {
        if (!(await lockPage(tx, id))) return false;
        const newest = await tx.pageVersion.findFirst({ where: { pageId: id }, orderBy: { seq: "desc" }, select: { content: true } });
        const row = await tx.page.findUniqueOrThrow({ where: { id }, include: withBlocks });
        const snapshot = snapshotOf(row);
        if (newest && sameSnapshot(newest.content, snapshot)) return false;
        await writeVersion(tx, { pageId: id, kind: "start", content: snapshot, at: clock.now() });
        return true;
      });
      if (wrote) added += 1;
    } catch (err) {
      logger.error({ err, pageId: id }, "page history check failed for a page");
    }
  }
  return added;
}
