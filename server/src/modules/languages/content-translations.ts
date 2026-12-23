import { Router } from "express";
import { z } from "zod";
import type { PrismaClient, SiteLanguage } from "../../generated/prisma/client.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import { richTextDoc } from "../content/rich-text.js";
import { bundledText, bundleFor } from "./bundled/index.js";
import { allLanguages, baseOf, translatedDocs } from "./languages.js";
import { applyTranslations, collectTexts, docSource, hashSource, isTranslatable } from "./translate.js";

/**
 * The added languages' texts for the admin's editors: every form shows them beside Georgian, English
 * and Russian (client/lib/translation-drafts.ts). A form asks for the translations of the texts it
 * holds, and sends the ones the admin wrote. They are the same translations as in Admin › Languages,
 * matched by the text in the language's base language (translate.ts).
 *
 * `source` is a plain text, or a formatted one (a rich-text document), whose translation is a document too.
 */
const source = z.union([z.string().trim().min(1).max(20_000), richTextDoc]);

const lookupInput = z.strictObject({ sources: z.array(source).max(1000) });

const saveInput = z.strictObject({
  items: z
    .array(
      z.union([
        z.strictObject({ code: z.string().max(3), source: z.string().trim().min(1).max(20_000), text: z.string().trim().max(20_000).nullable() }),
        z.strictObject({ code: z.string().max(3), source: richTextDoc, text: richTextDoc.nullable() }),
      ]),
    )
    .min(1)
    .max(1000),
});

type Source = z.infer<typeof source>;
type Value = Source | null;

export function contentTranslationRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  const websiteLanguages = async () => (await allLanguages(prisma)).filter((l) => l.enabled);

  /** The added languages the website shows. */
  router.get("/", async (_req, res) => {
    const languages = await websiteLanguages();
    res.json({ items: languages.map((l) => ({ code: l.code, nativeName: l.nativeName, shortLabel: l.shortLabel, baseLocale: baseOf(l) })) });
  });

  /**
   * The translations of `sources`, in their order: `texts` by language code, null = not translated.
   * `fixed`: a number, a link or a code, which the website shows the same in every language.
   */
  router.post("/lookup", async (req, res) => {
    const { sources } = parse(lookupInput, req.body);
    const languages = await websiteLanguages();
    const found = await Promise.all(languages.map((l) => lookup(prisma, l, sources)));
    res.json({
      items: sources.map((s, i) => ({
        fixed: typeof s === "string" && !isTranslatable(null, s),
        texts: Object.fromEntries(languages.map((l, n) => [l.code, found[n]![i]])),
      })),
    });
  });

  /** Saves translations; `text: null` or "" takes one away (the base language's text shows again). */
  router.put("/", async (req, res) => {
    const { items } = parse(saveInput, req.body);
    const codes = new Set((await allLanguages(prisma)).map((l) => l.code));
    if (items.some((i) => !codes.has(i.code))) throw new AppError(404, "NOT_FOUND", "That language doesn't exist.");
    // One entry per text and language (the last wins): the same text may stand in several fields.
    const rows = new Map(
      items.map((i) => {
        const key = typeof i.source === "string" ? i.source : docSource(i.source);
        const text = i.text === null || i.text === "" ? null : typeof i.text === "string" ? i.text : JSON.stringify(i.text);
        return [`${i.code} ${key}`, { languageCode: i.code, source: key, sourceHash: hashSource(key), text }] as const;
      }),
    );
    await prisma.$transaction(
      [...rows.values()].map((row) =>
        prisma.contentTranslation.upsert({
          where: { languageCode_sourceHash: { languageCode: row.languageCode, sourceHash: row.sourceHash } },
          create: row,
          update: { text: row.text },
        }),
      ),
    );
    res.json({ saved: rows.size });
  });

  return router;
}

async function lookup(prisma: PrismaClient, { code }: SiteLanguage, sources: Source[]): Promise<Value[]> {
  // A document's own texts too: one that isn't translated whole may have them translated one by one.
  const docs = await translatedDocs(prisma, code, sources.filter((s) => typeof s !== "string").map(docSource));
  const texts = [...new Set([...sources.filter((s) => typeof s === "string"), ...collectTexts(sources, docs)])];
  const rows = await prisma.contentTranslation.findMany({
    where: { languageCode: code, sourceHash: { in: texts.map(hashSource) } },
    select: { source: true, text: true },
  });
  const known = new Map(rows.map((r) => [r.source, r.text]));
  const bundle = bundleFor(code);
  const translations = new Map<string, string>();
  for (const text of texts) {
    // A text the website hasn't shown yet may have a ready-made translation, as it will on the website.
    const translated = known.has(text) ? known.get(text) : bundledText(bundle, text);
    if (translated) translations.set(text, translated);
  }
  return sources.map((s) => {
    if (typeof s === "string") return translations.get(s) ?? null;
    const whole = docs.get(docSource(s));
    if (whole) return whole as Source;
    return collectTexts(s).some((text) => translations.has(text)) ? applyTranslations(s, translations) : null;
  });
}
