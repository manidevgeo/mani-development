import { can, forbidden, type SessionRole } from "../access/permissions.js";
import { Router } from "express";
import { z } from "zod";
import type { Config } from "../../config/env.js";
import type { PrismaClient, SystemPageKey } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { systemClock, type Clock } from "../../lib/clock.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import {
  assertPageSlugAllowed,
  assertReadyImages,
  fieldError,
  findReadyImages,
  isUniqueViolation,
  localeQuery,
  optionalText,
  requiredText,
  slugField,
  slugTaken,
} from "../content/fields.js";
import { pageStyle, pageStyleInput } from "../content/style.js";
import { pick, toImage } from "../media/media.serialize.js";
import { customPagePath, recordAddressChange } from "../content/redirects.js";
import { adminSeo, publicSeo, seoColumns, seoInput } from "../content/seo.js";
import { iconPhotoIds, withIconPhotos } from "../content/icon-photos.js";
import { blockInput, imageIdsOf, toAdminBlock, toPublicBlock, writeBlocks, type BlockInput } from "./blocks.js";
import { applyMenu, followTitle, menuInput, readMenu } from "./menu.js";
import { PAGE_ORIGINALS } from "./page-originals.js";
import {
  loadSnapshot,
  lockPage,
  saveActivityMessage,
  snapshotOf,
  toVersionItem,
  withBlocks,
  writeVersion,
  type PageRow,
  type RestoreSource,
} from "./versions.js";

/** Pages with ordered sections and their menu placement (docs/API_CONTRACTS.md §8.1, §8.3, §8.4, §8.9). */

const pageInput = z.strictObject({
  slug: slugField,
  titleKa: requiredText(120),
  titleEn: optionalText(120),
  titleRu: optionalText(120),
  introKa: z.string().trim().max(400).default(""),
  introEn: optionalText(400),
  introRu: optionalText(400),
  eyebrowKa: optionalText(80),
  eyebrowEn: optionalText(80),
  eyebrowRu: optionalText(80),
  headlineKa: optionalText(200),
  headlineEn: optionalText(200),
  headlineRu: optionalText(200),
  isPublished: z.boolean(),
  style: pageStyleInput.optional(),
  blocks: z.array(blockInput).max(60),
  /** Omitted = leave the page's menu entries as they are. */
  menu: menuInput.optional(),
  /** Omitted = leave the stored search-engine fields as they are. */
  seo: seoInput.optional(),
  /**
   * Set when the editor holds a loaded history entry: that entry's id, or "original" for a built-in
   * page's original launch version. It only labels the new entry.
   */
  restoredFrom: z.union([z.literal("original"), z.uuid()]).optional(),
});

/** A page's menu entries are part of the menus: changing them from the page also needs "edit" on Menus. */
function assertMenuAllowed(role: SessionRole, menu: unknown) {
  if (menu !== undefined && !can(role, "navigation", "edit")) throw forbidden("Your role can't change the menus. Save the page without its menu settings.");
}

const pageTop = (input: z.output<typeof pageInput>) => ({
  eyebrowKa: input.eyebrowKa,
  eyebrowEn: input.eyebrowEn,
  eyebrowRu: input.eyebrowRu,
  headlineKa: input.headlineKa,
  headlineEn: input.headlineEn,
  headlineRu: input.headlineRu,
});

/** Home's opening (the hero) is always its first section, exactly once, and appears on no other page. */
function assertHeroRule(systemKey: string | null, blocks: BlockInput[]) {
  const heroes = blocks.flatMap((block, i) => (block.type === "hero" ? [i] : []));
  if (systemKey === "home") {
    // Shown, too: hidden, the site would fall back to an old heading the editor never shows.
    if (heroes.length !== 1 || heroes[0] !== 0 || blocks[0]?.style?.hidden) throw fieldError("blocks", "hero_first_on_home");
  } else if (heroes.length) {
    throw fieldError("blocks", "hero_only_on_home");
  }
}

const imagesOf = (input: z.output<typeof pageInput>) => [
  ...imageIdsOf(input.blocks),
  ...(input.seo?.ogImageId ? [input.seo.ogImageId] : []),
  ...iconPhotoIds([input.style, input.blocks]),
];

const kindOf = (kind: string) => (kind === "SYSTEM" ? "system" : "custom");

/** A built-in page's original launch version (architecture AD-5); custom pages have none. */
const originalOf = (page: { kind: string; systemKey: SystemPageKey | null }) =>
  page.kind === "SYSTEM" && page.systemKey ? (PAGE_ORIGINALS[page.systemKey] ?? null) : null;

function toAdminPage(page: PageRow, config: Config, menu: Awaited<ReturnType<typeof readMenu>>) {
  return {
    id: page.id,
    kind: kindOf(page.kind),
    systemKey: page.systemKey,
    slug: page.slug,
    titleKa: page.titleKa,
    titleEn: page.titleEn,
    titleRu: page.titleRu,
    introKa: page.introKa,
    introEn: page.introEn,
    introRu: page.introRu,
    eyebrowKa: page.eyebrowKa,
    eyebrowEn: page.eyebrowEn,
    eyebrowRu: page.eyebrowRu,
    headlineKa: page.headlineKa,
    headlineEn: page.headlineEn,
    headlineRu: page.headlineRu,
    isPublished: page.isPublished,
    style: pageStyle(page.style),
    blocks: page.blocks.map((b) => toAdminBlock(b, config)),
    menu,
    seo: adminSeo(page),
    /** Preview of seo.ogImageId for the editor. */
    ogImage: page.ogImage ? toImage(page.ogImage, config) : null,
    updatedAt: page.updatedAt.toISOString(),
  };
}

const notFound = () => new AppError(404, "NOT_FOUND", "That page doesn't exist.");
const versionNotFound = () => new AppError(404, "NOT_FOUND", "That version of the page doesn't exist.");
const originalNotFound = () => new AppError(404, "NOT_FOUND", "Only built-in pages have an original launch version.");
const idParam = z.uuid();

/** Only the page's own address can be "already used"; any other conflict fails the save with a 500. */
async function slugChecked<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (isUniqueViolation(error)) throw slugTaken();
    throw error;
  }
}

export function adminPageRoutes({ config, prisma, clock = systemClock }: { config: Config; prisma: PrismaClient; clock?: Clock }) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const pages = await prisma.page.findMany({
      orderBy: [{ kind: "desc" }, { updatedAt: "desc" }],
      include: { navItems: { select: { location: true, visible: true } } },
    });
    res.json({
      items: pages.map((p) => ({
        id: p.id,
        kind: kindOf(p.kind),
        systemKey: p.systemKey,
        slug: p.slug,
        titleKa: p.titleKa,
        titleEn: p.titleEn,
        titleRu: p.titleRu,
        isPublished: p.isPublished,
        inHeader: p.navItems.some((n) => n.location === "HEADER" && n.visible),
        inFooter: p.navItems.some((n) => n.location === "FOOTER" && n.visible),
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  });

  router.get("/:id", async (req, res) => {
    const page = await prisma.page.findUnique({ where: { id: parse(idParam, req.params.id) }, include: withBlocks });
    if (!page) throw notFound();
    res.json(await withIconPhotos(prisma, config, toAdminPage(page, config, await readMenu(prisma, page.id))));
  });

  // History (docs/API_CONTRACTS.md §8.9). Reads only: nothing is written and the website isn't refreshed.

  router.get("/:id/versions", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const page = await prisma.page.findUnique({ where: { id }, select: { kind: true, systemKey: true } });
    if (!page) throw notFound();
    const rows = await prisma.pageVersion.findMany({
      where: { pageId: id },
      orderBy: { seq: "desc" },
      // Never the content: the list stays small however large the pages are.
      select: { id: true, seq: true, kind: true, createdAt: true, authorName: true, restoredFrom: true, restoredFromAt: true },
    });
    res.json({ items: rows.map(toVersionItem), hasOriginal: originalOf(page) !== null });
  });

  // The original is committed code data, never a database row: loading it reads only the media library.
  router.get("/:id/original", async (req, res) => {
    const page = await prisma.page.findUnique({ where: { id: parse(idParam, req.params.id) }, select: { kind: true, systemKey: true } });
    if (!page) throw notFound();
    const original = originalOf(page);
    if (!original) throw originalNotFound();
    const loaded = await loadSnapshot(original, (ids) => findReadyImages(prisma, ids), config);
    res.json({ source: { kind: "original" }, ...loaded });
  });

  router.get("/:id/versions/:versionId", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const versionId = parse(idParam, req.params.versionId);
    const version = await prisma.pageVersion.findFirst({
      where: { id: versionId, pageId: id },
      select: { id: true, createdAt: true, content: true },
    });
    if (!version) throw versionNotFound();
    const loaded = await loadSnapshot(version.content, (ids) => findReadyImages(prisma, ids), config);
    res.json({ source: { kind: "version", id: version.id, at: version.createdAt.toISOString() }, ...loaded });
  });

  router.post("/", async (req, res) => {
    const input = parse(pageInput, req.body);
    assertMenuAllowed(req.session!.user.role, input.menu);
    // A new page has no history to restore from.
    if (input.restoredFrom !== undefined) throw fieldError("restoredFrom", "not_allowed");
    assertPageSlugAllowed(input.slug);
    assertHeroRule(null, input.blocks);
    await assertReadyImages(prisma, imagesOf(input));
    const user = req.session!.user;
    const { page, menu } = await prisma.$transaction(async (tx) => {
      const created = await slugChecked(
        tx.page.create({
          data: {
            kind: "CUSTOM",
            slug: input.slug,
            titleKa: input.titleKa,
            titleEn: input.titleEn,
            titleRu: input.titleRu,
            introKa: input.introKa,
            introEn: input.introEn,
            introRu: input.introRu,
            ...pageTop(input),
            style: pageStyle(input.style),
            isPublished: input.isPublished,
            publishedAt: input.isPublished ? new Date() : null,
            ...(input.seo ? seoColumns(input.seo) : {}),
          },
        }),
      );
      await writeBlocks(tx, { pageId: created.id }, input.blocks);
      if (input.menu) await applyMenu(tx, created, input.menu);
      const saved = await tx.page.findUniqueOrThrow({ where: { id: created.id }, include: withBlocks });
      await writeVersion(tx, { pageId: created.id, kind: "save", content: snapshotOf(saved), at: clock.now(), author: user });
      return { page: saved, menu: await readMenu(tx, created.id) };
    });
    // Committed: from here on the answer is success.
    await recordActivity(prisma, { kind: "page", message: `Page created: ${page.titleKa}`, actorId: user.id }).catch((err: unknown) =>
      req.log.error({ err }, "activity line for a saved page failed"),
    );
    res.status(201).json(await withIconPhotos(prisma, config, toAdminPage(page, config, menu)));
  });

  router.put("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const input = parse(pageInput, req.body);
    assertMenuAllowed(req.session!.user.role, input.menu);
    const found = await prisma.page.findUnique({ where: { id }, select: { kind: true, systemKey: true } });
    if (!found) throw notFound();
    const isSystem = found.kind === "SYSTEM";
    if (input.restoredFrom === "original" && !originalOf(found)) throw fieldError("restoredFrom", "original_only_built_in");
    // Built-in pages keep their address and are always published.
    if (!isSystem) assertPageSlugAllowed(input.slug);
    assertHeroRule(found.systemKey, input.blocks);
    await assertReadyImages(prisma, imagesOf(input));
    const user = req.session!.user;

    const { page, menu, source } = await prisma.$transaction(async (tx) => {
      // One save of a page at a time; history numbers are picked under this lock.
      if (!(await lockPage(tx, id))) throw notFound();
      const before = await tx.page.findUniqueOrThrow({ where: { id }, include: withBlocks });

      // Where a loaded version came from. It only labels the new entry: what's saved is the body.
      let source: RestoreSource | null = null;
      if (input.restoredFrom === "original") {
        source = { restoredFrom: "original" };
      } else if (input.restoredFrom) {
        const from = await tx.pageVersion.findUnique({ where: { id: input.restoredFrom }, select: { pageId: true, createdAt: true } });
        if (from && from.pageId !== id) throw fieldError("restoredFrom", "unknown_restore_source");
        // An entry removed meanwhile can't be told from one that never existed: "an earlier version".
        source = from ? { restoredFrom: "version", restoredFromAt: from.createdAt } : { restoredFrom: "earlier" };
      }

      // The first save since history began keeps the state the page had before it.
      if ((await tx.pageVersion.count({ where: { pageId: id } })) === 0) {
        await writeVersion(tx, { pageId: id, kind: "start", content: snapshotOf(before), at: clock.now() });
      }

      await slugChecked(
        tx.page.update({
          where: { id },
          data: {
            titleKa: input.titleKa,
            titleEn: input.titleEn,
            titleRu: input.titleRu,
            introKa: input.introKa,
            introEn: input.introEn,
            introRu: input.introRu,
            ...pageTop(input),
            ...(input.style ? { style: pageStyle(input.style) } : {}),
            ...(input.seo ? seoColumns(input.seo) : {}),
            ...(isSystem
              ? {}
              : {
                  slug: input.slug,
                  isPublished: input.isPublished,
                  publishedAt: input.isPublished ? (before.publishedAt ?? new Date()) : null,
                }),
          },
        }),
      );
      if (!isSystem && before.isPublished && before.slug !== input.slug) {
        await recordAddressChange(tx, customPagePath(before.slug), customPagePath(input.slug));
      }
      await writeBlocks(tx, { pageId: id }, input.blocks);
      const titles = { titleKa: input.titleKa, titleEn: input.titleEn, titleRu: input.titleRu };
      if (input.menu) await applyMenu(tx, { id, ...titles }, input.menu);
      else await followTitle(tx, id, before, titles);

      const saved = await tx.page.findUniqueOrThrow({ where: { id }, include: withBlocks });
      await writeVersion(tx, { pageId: id, kind: "save", content: snapshotOf(saved), at: clock.now(), author: user, source });
      return { page: saved, menu: await readMenu(tx, id), source };
    });
    // Committed: from here on the answer is success.
    await recordActivity(prisma, { kind: "page", message: saveActivityMessage(page.titleKa, source), actorId: user.id }).catch(
      (err: unknown) => req.log.error({ err }, "activity line for a saved page failed"),
    );
    res.json(await withIconPhotos(prisma, config, toAdminPage(page, config, menu)));
  });

  router.delete("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const page = await prisma.page.findUnique({ where: { id }, select: { kind: true, titleKa: true } });
    if (!page) throw notFound();
    if (page.kind === "SYSTEM") throw new AppError(409, "SYSTEM_PAGE", "Built-in pages can't be deleted.");
    await prisma.page.delete({ where: { id } });
    await recordActivity(prisma, { kind: "page", message: `Page deleted: ${page.titleKa}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  return router;
}

export function publicPageRoutes({ config, prisma }: { config: Config; prisma: PrismaClient }) {
  const router = Router();

  router.get("/:slug", async (req, res) => {
    const { locale } = parse(localeQuery, req.query);
    // Both reads at once: the settings row (SEO fallbacks) doesn't depend on the page.
    const [page, settings] = await Promise.all([
      prisma.page.findFirst({
        where: { slug: String(req.params.slug), isPublished: true },
        include: withBlocks,
      }),
      prisma.siteSettings.findUniqueOrThrow({ where: { id: 1 }, include: { defaultOgImage: true } }),
    ]);
    if (!page) throw notFound();
    const title = pick(page.titleKa, page.titleEn, page.titleRu, locale);
    const intro = pick(page.introKa, page.introEn, page.introRu, locale);
    res.json({
      id: page.id,
      slug: page.slug,
      title,
      intro,
      eyebrow: pick(page.eyebrowKa ?? "", page.eyebrowEn, page.eyebrowRu, locale),
      // The visible heading; most pages use their title.
      headline: pick(page.headlineKa ?? "", page.headlineEn, page.headlineRu, locale) || title,
      seo: publicSeo(
        page,
        locale,
        {
          title,
          description: intro || pick(settings.defaultSeoDescriptionKa, settings.defaultSeoDescriptionEn, settings.defaultSeoDescriptionRu, locale),
          image: settings.defaultOgImage,
        },
        config,
      ),
      ...(await withIconPhotos(prisma, config, {
        style: pageStyle(page.style),
        blocks: page.blocks.map((b) => toPublicBlock(b, config, locale)).filter((b) => b !== null),
      }, locale)),
      updatedAt: page.updatedAt.toISOString(),
    });
  });

  return router;
}
