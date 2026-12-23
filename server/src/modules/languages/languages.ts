import type { AddressInfo } from "node:net";
import { Router, type Express, type RequestHandler, type Response } from "express";
import { z } from "zod";
import type { Prisma, PrismaClient, SiteLanguage } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { AppError } from "../../lib/errors.js";
import { isReservedSlug } from "../../lib/slug.js";
import { parse } from "../../lib/validate.js";
import { isUniqueViolation } from "../content/fields.js";
import { LOCALES, type Locale } from "../media/media.serialize.js";
import { bundledText, bundleFor } from "./bundled/index.js";
import { applyTranslations, collectDocs, collectTexts, DOC_PREFIX, hashSource, readDoc } from "./translate.js";

/**
 * Languages the admin adds (Admin › Languages), on top of the built-in Georgian, English and
 * Russian. See translate.ts for how their texts are served.
 */

// ─── The language list, remembered briefly (every public request may need it) ───

const MEMORY_MS = 10_000;
let remembered: { at: number; languages: SiteLanguage[] } | null = null;

export async function allLanguages(prisma: PrismaClient): Promise<SiteLanguage[]> {
  if (remembered && Date.now() - remembered.at < MEMORY_MS) return remembered.languages;
  const languages = await prisma.siteLanguage.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  remembered = { at: Date.now(), languages };
  return languages;
}

/** After an admin change: the next request reads the list again. */
const forget = () => {
  remembered = null;
};

export const baseOf = (language: SiteLanguage): Locale =>
  (LOCALES as readonly string[]).includes(language.baseLocale) ? (language.baseLocale as Locale) : "en";

// ─── The public API in an added language ───

/**
 * For /api/public: a request in an added language (`?locale=de`, or `locale` in a form's body)
 * is answered in the language's base, and the answer's texts are then translated. Texts the
 * website shows that have no translation yet are recorded, so the admin finds them in the list.
 * A failure while translating never breaks the page: the answer goes out in the base language.
 */
export function addedLanguages({ prisma }: { prisma: PrismaClient }): RequestHandler {
  return async (req, res, next) => {
    try {
      const fromQuery = typeof req.query.locale === "string" ? req.query.locale : null;
      const body = req.body as Record<string, unknown> | undefined;
      const fromBody = body && typeof body === "object" && typeof body.locale === "string" ? body.locale : null;
      const code = fromQuery ?? fromBody;
      if (!code || (LOCALES as readonly string[]).includes(code) || !/^[a-z]{2,3}$/.test(code)) return next();
      const language = (await allLanguages(prisma)).find((l) => l.code === code);
      if (!language) return next();
      const base = baseOf(language);

      if (fromBody !== null && body) {
        body.locale = base;
        // A call request names the service the visitor picked by its title on the page, so in this
        // language: the company reads it in the language the website was written in.
        if (typeof body.service === "string" && body.service.trim()) {
          const row = await prisma.contentTranslation.findFirst({ where: { languageCode: language.code, text: body.service.trim() }, select: { source: true } });
          if (row) body.service = row.source;
        }
      }
      if (fromQuery !== null) {
        // Express 5 parses the query on every read: give this request its own copy with the base.
        Object.defineProperty(req, "query", { value: { ...req.query, locale: base }, configurable: true, writable: true, enumerable: true });
        translateAnswer(res, prisma, language.code);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

function translateAnswer(res: Response, prisma: PrismaClient, code: string) {
  const send = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 400) return send(body);
    translateBody(prisma, code, body).then(
      (translated) => send(translated),
      () => send(body),
    );
    return res;
  }) as Response["json"];
}

/** Translates one answer and records its untranslated texts. */
async function translateBody(prisma: PrismaClient, code: string, body: unknown): Promise<unknown> {
  const docs = await translatedDocs(prisma, code, collectDocs(body));
  const texts = collectTexts(body, docs);
  if (texts.length === 0) return applyTranslations(body, new Map(), docs);
  const entries = texts.map((source) => ({ source, hash: hashSource(source) }));
  const hashes = entries.map((e) => e.hash);
  const rows = await prisma.contentTranslation.findMany({
    where: { languageCode: code, sourceHash: { in: hashes } },
    select: { source: true, sourceHash: true, text: true },
  });
  const known = new Set(rows.map((r) => r.sourceHash));
  // A text seen for the first time is recorded, translated already when a ready-made translation has it.
  const bundle = bundleFor(code);
  const missing = entries.filter((e) => !known.has(e.hash)).map((e) => ({ ...e, text: bundledText(bundle, e.source) }));
  if (missing.length) {
    await prisma.contentTranslation.createMany({
      data: missing.map((e) => ({ languageCode: code, source: e.source, sourceHash: e.hash, text: e.text })),
      skipDuplicates: true,
    });
  }
  const translations = new Map([
    ...rows.filter((r) => r.text).map((r) => [r.source, r.text as string] as const),
    ...missing.filter((e) => e.text).map((e) => [e.source, e.text as string] as const),
  ]);
  return applyTranslations(body, translations, docs);
}

/** The formatted documents among `sources` that have a translation of their own (written in the page editors). */
export async function translatedDocs(prisma: PrismaClient, code: string, sources: string[]): Promise<Map<string, unknown>> {
  if (sources.length === 0) return new Map();
  const rows = await prisma.contentTranslation.findMany({
    where: { languageCode: code, sourceHash: { in: sources.map(hashSource) }, text: { not: null } },
    select: { source: true, text: true },
  });
  return new Map(rows.map((r) => [r.source, readDoc(r.text!)] as const).filter((e) => e[1] !== null));
}

/** Whole translated documents are edited beside their original, not in the list of texts. */
const LISTED = { NOT: { source: { startsWith: DOC_PREFIX } } } satisfies Prisma.ContentTranslationWhereInput;

// ─── Public: which languages the website offers ───

const toPublic = (l: SiteLanguage) => ({
  code: l.code,
  nativeName: l.nativeName,
  shortLabel: l.shortLabel,
  baseLocale: baseOf(l),
  updatedAt: l.updatedAt.toISOString(),
});

/** GET /api/public/languages (the switcher) and /api/public/languages/:code (with the interface texts). */
export function publicLanguageRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    const languages = (await allLanguages(prisma)).filter((l) => l.enabled);
    res.json({ items: languages.map(toPublic) });
  });
  router.get("/:code", async (req, res) => {
    const language = (await allLanguages(prisma)).find((l) => l.code === req.params.code && l.enabled);
    if (!language) throw notFound();
    res.json({ ...toPublic(language), uiStrings: uiStringsOf(language) });
  });
  return router;
}

// ─── Admin ───

const notFound = () => new AppError(404, "NOT_FOUND", "That language doesn't exist.");

const uiStrings = z
  .record(z.string().regex(/^[a-z]+:[A-Za-z0-9_.-]{1,200}$/), z.string().max(4000))
  .refine((map) => Object.keys(map).length <= 3000, { message: "too_many" })
  // Empty means "use the base language's text".
  .transform((map) => Object.fromEntries(Object.entries(map).filter(([, v]) => v.trim() !== "")));

const languageInput = z.strictObject({
  code: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/, "invalid_code"),
  nativeName: z.string().trim().min(1).max(40),
  shortLabel: z.string().trim().min(1).max(4),
  baseLocale: z.enum(LOCALES).default("en"),
  enabled: z.boolean().default(false),
});

const languagePatch = z.strictObject({
  nativeName: z.string().trim().min(1).max(40).optional(),
  shortLabel: z.string().trim().min(1).max(4).optional(),
  baseLocale: z.enum(LOCALES).optional(),
  enabled: z.boolean().optional(),
  position: z.number().int().min(0).max(100).optional(),
  uiStrings: uiStrings.optional(),
});

const textsQuery = z.object({
  q: z.string().trim().max(200).optional(),
  state: z.enum(["all", "missing", "done"]).default("all"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

const textsPatch = z.strictObject({
  items: z
    .array(z.strictObject({ id: z.uuid(), text: z.string().max(20_000).nullable() }))
    .min(1)
    .max(500),
});

const PAGE_SIZE = 100;

function uiStringsOf(l: SiteLanguage): Record<string, string> {
  const value = l.uiStrings;
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string"));
}

async function counts(prisma: PrismaClient) {
  const rows = await prisma.contentTranslation.groupBy({ by: ["languageCode"], where: LISTED, _count: { _all: true, text: true } });
  return new Map(rows.map((r) => [r.languageCode, { total: r._count._all, translated: r._count.text }]));
}

const toAdmin = (l: SiteLanguage, count?: { total: number; translated: number }) => ({
  ...toPublic(l),
  enabled: l.enabled,
  position: l.position,
  uiStrings: uiStringsOf(l),
  texts: count ?? { total: 0, translated: 0 },
});

/**
 * Admin › Languages. `getApp` is the API itself: "Find texts" asks it for every public page in
 * the language, which records every text the website shows.
 */
export function adminLanguageRoutes({ prisma, getApp }: { prisma: PrismaClient; getApp: () => Express }) {
  const router = Router();

  const load = async (code: string) => {
    const language = await prisma.siteLanguage.findUnique({ where: { code } });
    if (!language) throw notFound();
    return language;
  };

  router.get("/", async (_req, res) => {
    const [languages, count] = await Promise.all([
      prisma.siteLanguage.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
      counts(prisma),
    ]);
    res.json({ items: languages.map((l) => toAdmin(l, count.get(l.code))) });
  });

  router.post("/", async (req, res) => {
    const input = parse(languageInput, req.body);
    if ((LOCALES as readonly string[]).includes(input.code) || isReservedSlug(input.code)) {
      throw new AppError(409, "CODE_TAKEN", "That code is already used by the website.");
    }
    // The code becomes an address prefix (/de): it can't be a page's address too.
    if (await prisma.page.findFirst({ where: { slug: input.code }, select: { id: true } })) {
      throw new AppError(409, "CODE_TAKEN", "A page already uses that address.");
    }
    const position = await prisma.siteLanguage.count();
    try {
      // Hebrew and any other language with ready-made texts starts with its interface translated.
      const ui = bundleFor(input.code)?.ui;
      const language = await prisma.siteLanguage.create({ data: { ...input, position, ...(ui ? { uiStrings: ui } : {}) } });
      forget();
      await recordActivity(prisma, { kind: "settings", message: `Language added: ${language.nativeName}`, actorId: req.session!.user.id });
      res.status(201).json(toAdmin(language));
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError(409, "CODE_TAKEN", "That language already exists.");
      throw error;
    }
  });

  router.patch("/:code", async (req, res) => {
    const input = parse(languagePatch, req.body);
    await load(req.params.code);
    const language = await prisma.siteLanguage.update({
      where: { code: req.params.code },
      data: { ...input, uiStrings: input.uiStrings as Prisma.InputJsonValue | undefined },
    });
    forget();
    await recordActivity(prisma, { kind: "settings", message: `Language changed: ${language.nativeName}`, actorId: req.session!.user.id });
    res.json(toAdmin(language, (await counts(prisma)).get(language.code)));
  });

  router.delete("/:code", async (req, res) => {
    const language = await load(req.params.code);
    await prisma.siteLanguage.delete({ where: { code: language.code } });
    forget();
    await recordActivity(prisma, { kind: "settings", message: `Language removed: ${language.nativeName}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  router.get("/:code/texts", async (req, res) => {
    const language = await load(req.params.code);
    const { q, state, page } = parse(textsQuery, req.query);
    const where: Prisma.ContentTranslationWhereInput = {
      languageCode: language.code,
      ...LISTED,
      ...(state === "missing" ? { text: null } : state === "done" ? { text: { not: null } } : {}),
      ...(q ? { OR: [{ source: { contains: q, mode: "insensitive" } }, { text: { contains: q, mode: "insensitive" } }] } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.contentTranslation.findMany({
        where,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, source: true, text: true },
      }),
      prisma.contentTranslation.count({ where }),
    ]);
    res.json({ items, total, page, pageSize: PAGE_SIZE });
  });

  router.patch("/:code/texts", async (req, res) => {
    const language = await load(req.params.code);
    const { items } = parse(textsPatch, req.body);
    await prisma.$transaction(
      items.map((item) =>
        prisma.contentTranslation.updateMany({
          where: { id: item.id, languageCode: language.code },
          data: { text: item.text?.trim() ? item.text.trim() : null },
        }),
      ),
    );
    res.json({ saved: items.length });
  });

  router.post("/:code/scan", async (req, res) => {
    const language = await load(req.params.code);
    const before = await prisma.contentTranslation.count({ where: { languageCode: language.code, ...LISTED } });
    await scanWebsite(prisma, getApp(), language.code);
    await fillFromBundle(prisma, language.code);
    const after = await prisma.contentTranslation.count({ where: { languageCode: language.code, ...LISTED } });
    res.json({ added: after - before, total: after });
  });

  return router;
}

/**
 * Gives texts recorded before their ready-made translation existed (a language added before an
 * update that brought one) that translation. Texts the admin translated are left alone.
 */
async function fillFromBundle(prisma: PrismaClient, code: string) {
  const bundle = bundleFor(code);
  if (!bundle) return;
  const empty = await prisma.contentTranslation.findMany({ where: { languageCode: code, text: null }, select: { id: true, source: true } });
  const updates = empty.flatMap((row) => {
    const text = bundledText(bundle, row.source);
    return text ? [prisma.contentTranslation.update({ where: { id: row.id }, data: { text } })] : [];
  });
  if (updates.length) await prisma.$transaction(updates);
}

/**
 * Reads every public answer the website uses, in the added language, through the API itself (a
 * private listener on this machine for the length of the scan), so every text is recorded.
 */
async function scanWebsite(prisma: PrismaClient, app: Express, code: string) {
  const [pages, projects] = await Promise.all([
    prisma.page.findMany({ where: { isPublished: true }, select: { slug: true } }),
    prisma.project.findMany({ where: { isPublished: true }, select: { slug: true } }),
  ]);
  const paths = [
    "/api/public/settings",
    "/api/public/navigation",
    "/api/public/services",
    "/api/public/team",
    "/api/public/testimonials",
    "/api/public/slides",
    "/api/public/contact-form",
    "/api/public/request-form",
    "/api/public/projects",
    ...projects.map((p) => `/api/public/projects/${encodeURIComponent(p.slug)}`),
    ...pages.map((p) => `/api/public/pages/${encodeURIComponent(p.slug)}`),
  ];
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const { port } = server.address() as AddressInfo;
    // A few at a time: the API's own database pool is shared with visitors.
    for (let i = 0; i < paths.length; i += 4) {
      await Promise.all(
        paths.slice(i, i + 4).map((path) =>
          fetch(`http://127.0.0.1:${port}${path}?locale=${code}`, { signal: AbortSignal.timeout(15_000) })
            .then((r) => r.arrayBuffer())
            .catch(() => undefined),
        ),
      );
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
