/**
 * Today's text of the built-in pages, as page sections (docs/superpowers/specs/2026-11-27-editable-site-pages-design.md).
 *
 * Reads the website's language files (client/i18n/locales/{ka,en,ru}) and builds the sections that
 * reproduce each built-in page, so the first version stored in the database looks exactly like the
 * fixed page it replaces. Run once per page group to write a migration:
 *
 *   npx tsx scripts/builtin-pages.ts <migration-folder-name>
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LOCALES = ["ka", "en", "ru"] as const;
type Locale = (typeof LOCALES)[number];
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the language files' own shape
type Texts = Record<Locale, { about: Json; services: Json; company: Json }>;
type Section = Record<string, unknown> & { type: string };

const HERE = dirname(fileURLToPath(import.meta.url));
const LOCALE_DIR = join(HERE, "..", "..", "client", "i18n", "locales");

export function loadLocales(dir = LOCALE_DIR): Texts {
  const read = (locale: Locale, ns: string) => JSON.parse(readFileSync(join(dir, locale, `${ns}.json`), "utf8"));
  return Object.fromEntries(LOCALES.map((l) => [l, { about: read(l, "about"), services: read(l, "services"), company: read(l, "company") }])) as Texts;
}

/** The website marks a stressed phrase with <em> in some titles; the database stores plain text. */
const plain = (text: unknown) => String(text ?? "").replace(/<\/?em>/g, "");

/** `{ nameKa, nameEn, nameRu }` from the same path in each language. */
function tri<K extends string>(name: K, texts: Texts, get: (t: Texts[Locale]) => unknown) {
  return Object.fromEntries(LOCALES.map((l) => [`${name}${l === "ka" ? "Ka" : l === "en" ? "En" : "Ru"}`, plain(get(texts[l]))])) as Record<`${K}Ka` | `${K}En` | `${K}Ru`, string>;
}

/** One entry per item of a list that has the same length in every language. */
function list<T extends Record<string, unknown>>(texts: Texts, get: (t: Texts[Locale]) => unknown[], build: (at: (l: Locale) => Json) => T): T[] {
  const length = get(texts.ka).length;
  for (const l of LOCALES) {
    if (get(texts[l]).length !== length) throw new Error(`The ${l} list has ${get(texts[l]).length} items, Georgian has ${length}.`);
  }
  return Array.from({ length }, (_, i) => build((l) => get(texts[l])[i]));
}

const triFrom = <K extends string>(name: K, at: (l: Locale) => Json, field: string) =>
  Object.fromEntries(LOCALES.map((l) => [`${name}${l === "ka" ? "Ka" : l === "en" ? "En" : "Ru"}`, plain(at(l)?.[field])])) as Record<`${K}Ka` | `${K}En` | `${K}Ru`, string>;

const doc = (paragraphs: string[]) => ({ type: "doc", content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text: plain(text) }] })) });

const style = (extra: Record<string, unknown> = {}) => ({ padding: "none", ...extra });

export function aboutTop(t: Texts) {
  return { ...tri("eyebrow", t, (x) => x.about.page.eyebrow), ...tri("headline", t, (x) => x.about.page.title), ...tri("intro", t, (x) => x.about.page.lead) };
}

export function servicesTop(t: Texts) {
  return { ...tri("eyebrow", t, (x) => x.services.page.eyebrow), ...tri("headline", t, (x) => x.services.page.title), ...tri("intro", t, (x) => x.services.page.lead) };
}

export function aboutSections(t: Texts): Section[] {
  return [
    {
      type: "feature",
      imageSide: "left",
      imageKey: "drawings",
      ...tri("imageAlt", t, (x) => x.about.story.imageAlt),
      ...tri("eyebrow", t, (x) => x.about.story.eyebrow),
      ...tri("title", t, (x) => x.about.story.title),
      docKa: doc(t.ka.about.story.paragraphs),
      docEn: doc(t.en.about.story.paragraphs),
      docRu: doc(t.ru.about.story.paragraphs),
      ...tri("quote", t, (x) => x.about.story.quote),
      ...tri("quoteSource", t, (x) => x.about.story.quoteAuthor),
      style: style(),
    },
    {
      type: "points",
      ...tri("eyebrow", t, (x) => x.about.mission.eyebrow),
      ...tri("title", t, (x) => x.about.mission.title),
      ...tri("lead", t, (x) => x.about.mission.lead),
      layout: "side",
      look: "tiles",
      items: list(t, (x) => x.about.mission.values, (at) => ({ ...triFrom("title", at, "title"), ...triFrom("body", at, "body") })),
      style: style({ surface: "night" }),
    },
    {
      type: "stats",
      ...tri("label", t, (x) => x.about.numbers.label),
      items: list(t, (x) => x.company.stats, (at) => ({ ...triFrom("value", at, "value"), ...triFrom("label", at, "label"), ...triFrom("note", at, "note") })),
      style: style({ lines: "bottom" }),
    },
    {
      type: "points",
      ...tri("eyebrow", t, (x) => x.about.standards.eyebrow),
      ...tri("title", t, (x) => x.about.standards.title),
      ...tri("note", t, (x) => x.about.standards.note),
      layout: "side",
      look: "ruled",
      items: list(t, (x) => x.about.standards.items, (at) => ({ ...triFrom("title", at, "title"), ...triFrom("body", at, "body") })),
      style: style(),
    },
    {
      type: "steps",
      ...tri("eyebrow", t, (x) => x.about.milestones.eyebrow),
      ...tri("title", t, (x) => x.about.milestones.title),
      marker: "label",
      items: list(t, (x) => x.about.milestones.items, (at) => ({ ...triFrom("label", at, "year"), ...triFrom("title", at, "title"), ...triFrom("body", at, "body") })),
      style: style({ lines: "top" }),
    },
    { type: "team", ...tri("eyebrow", t, (x) => x.about.team.eyebrow), ...tri("title", t, (x) => x.about.team.title), style: style() },
  ];
}

export function servicesSections(t: Texts): Section[] {
  const audience = (l: Locale, best: unknown) => String(t[l].services.models.bestFor).replace("{{audience}}", String(best));
  return [
    { type: "servicesList", style: style() },
    {
      type: "steps",
      ...tri("eyebrow", t, (x) => x.services.steps.eyebrow),
      ...tri("title", t, (x) => x.services.steps.title),
      marker: "number",
      items: list(t, (x) => x.services.steps.items, (at) => ({ ...triFrom("title", at, "title"), ...triFrom("body", at, "body") })),
      style: style({ surface: "night" }),
    },
    {
      type: "points",
      ...tri("eyebrow", t, (x) => x.services.models.eyebrow),
      ...tri("title", t, (x) => x.services.models.title),
      layout: "stacked",
      look: "cards",
      items: list(t, (x) => x.services.models.items, (at) => ({
        ...triFrom("title", at, "name"),
        ...triFrom("body", at, "body"),
        extraKa: audience("ka", at("ka").best),
        extraEn: audience("en", at("en").best),
        extraRu: audience("ru", at("ru").best),
      })),
      style: style(),
    },
    {
      type: "faq",
      ...tri("title", t, (x) => x.services.faq.title),
      items: list(t, (x) => x.services.faq.items, (at) => ({ ...triFrom("q", at, "q"), ...triFrom("a", at, "a") })),
      // The FAQ draws its own rule, across the content width only.
      style: style(),
    },
  ];
}

const sqlText = (value: string) => `'${value.replace(/'/g, "''")}'`;
const sqlJson = (value: unknown) => `${sqlText(JSON.stringify(value))}::jsonb`;

/** The column names of the page top fields. */
const COLUMN: Record<string, string> = {
  eyebrowKa: "eyebrow_ka",
  eyebrowEn: "eyebrow_en",
  eyebrowRu: "eyebrow_ru",
  headlineKa: "headline_ka",
  headlineEn: "headline_en",
  headlineRu: "headline_ru",
  introKa: "intro_ka",
  introEn: "intro_en",
  introRu: "intro_ru",
};

function pageSql(systemKey: string, top: Record<string, string>, sections: Section[]): string {
  const page = `(SELECT "id" FROM "pages" WHERE "system_key" = ${sqlText(systemKey)})`;
  const sets = Object.entries(top).map(([field, value]) => `"${COLUMN[field]}" = ${sqlText(value)}`);
  const lines = [
    `-- ${systemKey}: today's fixed page, as sections.`,
    `UPDATE "pages" SET ${sets.join(", ")} WHERE "system_key" = ${sqlText(systemKey)};`,
    // Sections an admin added before this change keep their order, after the new ones.
    `UPDATE "content_blocks" SET "position" = "position" + ${sections.length} WHERE "page_id" = ${page};`,
  ];
  sections.forEach((section, position) => {
    const { type, ...data } = section;
    const dbType = type === "servicesList" ? "services-list" : type;
    lines.push(
      `INSERT INTO "content_blocks" ("id", "page_id", "position", "type", "data") SELECT gen_random_uuid(), "id", ${position}, ${sqlText(dbType)}, ${sqlJson(data)} FROM "pages" WHERE "system_key" = ${sqlText(systemKey)};`,
    );
  });
  return lines.join("\n");
}

/** The migration that fills About and Services (Part A). */
export function migrationSql(t: Texts): string {
  return [pageSql("about", aboutTop(t), aboutSections(t)), pageSql("services", servicesTop(t), servicesSections(t))].join("\n\n") + "\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const name = process.argv[2];
  if (!name) throw new Error("Give the migration folder name, e.g. 20261128000000_builtin_about_services");
  const folder = join(HERE, "..", "prisma", "migrations", name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "migration.sql"), migrationSql(loadLocales()));
  console.log(`Wrote ${join(folder, "migration.sql")}`);
}
