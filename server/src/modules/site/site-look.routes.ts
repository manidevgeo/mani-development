import { Router } from "express";
import { z } from "zod";
import type { Prisma, PrismaClient, SiteLook } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import type { Config } from "../../config/env.js";
import { assertReadyImages, localeQuery } from "../content/fields.js";
import { iconPhotoIds, withIconPhotos } from "../content/icon-photos.js";
import { elementStyle, elementStyleInput, type ElementStyles } from "../content/style.js";
import { LOCALES, type Locale } from "../media/media.serialize.js";

/**
 * What the edit page changes outside the pages' own sections (docs/API_CONTRACTS.md §8.10): the
 * website's fixed texts (buttons, labels, footer lines) in the built-in languages, and the look of
 * single texts and containers (header, footer, one service's card). An added language's fixed texts
 * are its `uiStrings` (languages.ts).
 */

const MAX_ENTRIES = 3000;

// The same shape as an added language's interface texts (languages.ts).
const textKey = z.string().regex(/^[a-z]+:[A-Za-z0-9_.-]{1,200}$/);
/** null or "" = back to the website's own wording. */
const textChanges = z.record(textKey, z.string().max(4000).nullable());
/** null = back to the design. */
const styleChanges = z.record(z.string().regex(/^[a-z]+\.[A-Za-z0-9:_.-]{1,200}$/), elementStyleInput.nullable());

const lookPatch = z.strictObject({
  texts: z.strictObject({ ka: textChanges.optional(), en: textChanges.optional(), ru: textChanges.optional() }).optional(),
  styles: styleChanges.optional(),
});

type Texts = Record<Locale, Record<string, string>>;
type Look = { texts: Texts; styles: ElementStyles };

const bag = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Its styles with the addresses of their photos. */
const shown = async (prisma: PrismaClient, config: Config, styles: ElementStyles, locale?: Locale) => (await withIconPhotos(prisma, config, { elements: styles }, locale)).elements;

/** The stored row, checked again: nothing but texts and known styles ever reaches the website. */
function read(row: Pick<SiteLook, "texts" | "styles"> | null): Look {
  const texts = Object.fromEntries(
    LOCALES.map((l) => [l, Object.fromEntries(Object.entries(bag(bag(row?.texts)[l])).filter((e): e is [string, string] => typeof e[1] === "string"))]),
  ) as Texts;
  const styles: ElementStyles = {};
  for (const [key, value] of Object.entries(bag(row?.styles))) {
    const parsed = elementStyleInput.safeParse(value);
    const own = parsed.success ? elementStyle(parsed.data) : null;
    if (own) styles[key] = own;
  }
  return { texts, styles };
}

const load = async (prisma: PrismaClient) => read(await prisma.siteLook.findUnique({ where: { id: 1 } }));

export function adminSiteLookRoutes({ config, prisma }: { config: Config; prisma: PrismaClient }) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const look = await load(prisma);
    res.json({ ...look, styles: await shown(prisma, config, look.styles) });
  });

  // Only what changed is sent, so two people editing different texts never undo each other.
  router.patch("/", async (req, res) => {
    const input = parse(lookPatch, req.body);
    await assertReadyImages(prisma, iconPhotoIds({ elements: input.styles ?? {} }));
    const look = await prisma.$transaction(async (tx) => {
      await tx.siteLook.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
      await tx.$queryRaw`SELECT "id" FROM "site_look" WHERE "id" = 1 FOR UPDATE`;
      const next = read(await tx.siteLook.findUnique({ where: { id: 1 } }));
      for (const locale of LOCALES) {
        for (const [key, text] of Object.entries(input.texts?.[locale] ?? {})) {
          if (text?.trim()) next.texts[locale][key] = text.trim();
          else delete next.texts[locale][key];
        }
        if (Object.keys(next.texts[locale]).length > MAX_ENTRIES) throw tooMany();
      }
      for (const [key, value] of Object.entries(input.styles ?? {})) {
        const own = value ? elementStyle(value) : null;
        if (own) next.styles[key] = own;
        else delete next.styles[key];
      }
      if (Object.keys(next.styles).length > MAX_ENTRIES) throw tooMany();
      await tx.siteLook.update({ where: { id: 1 }, data: { texts: next.texts as Prisma.InputJsonValue, styles: next.styles as Prisma.InputJsonValue } });
      return next;
    });
    await recordActivity(prisma, { kind: "settings", message: "Website texts and colors updated", actorId: req.session!.user.id });
    res.json({ ...look, styles: await shown(prisma, config, look.styles) });
  });

  return router;
}

const tooMany = () => new AppError(409, "TOO_MANY", "Too many texts or styles.");

/** The fixed texts in one language and every style. Not secret: the website draws them. */
export function publicSiteLookRoutes({ config, prisma }: { config: Config; prisma: PrismaClient }) {
  const router = Router();
  router.get("/", async (req, res) => {
    const { locale } = parse(localeQuery, req.query);
    const { texts, styles } = await load(prisma);
    res.json({ texts: texts[locale], styles: await shown(prisma, config, styles, locale) });
  });
  return router;
}
