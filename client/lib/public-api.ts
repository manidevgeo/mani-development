// Server-side reads of the public API for Server Components, generateMetadata, sitemap and robots.
//
// Every reader is a `use cache` function (Cache Components, node_modules/next/dist/docs/01-app/
// 01-getting-started/08-caching.md): the result joins the prerendered page and is refreshed in the
// background about once a minute (`cacheLife`), and each carries a `cacheTag` that app/api/revalidate
// expires the moment an admin saves (the API calls it), so changes show within seconds.
//
// When the API can't be reached at run time, the cached reader throws, so the failure is never saved in place
// of the last good copy, and a later visit tries again. The exported readers catch that and fall
// back to empty lists and default settings only when no good copy exists yet.
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import type { ProjectCard, ProjectDetail, PublicPage } from "./api";
import {
  EMPTY_SETTINGS,
  SLUG_RE,
  isSafeLink,
  toProject,
  type Menus,
  type PublicContactForm,
  type PublicRequestForm,
  type PublicReview,
  type PublicService,
  type PublicSettings,
  type PublicSeo,
  type PublicSlide,
  type PublicTeamMember,
  type PublicTestimonial,
  type SitemapEntry,
} from "./public-types";
import type { Project } from "./types";
import { LOCALE_CODE, hasLocale, type AddedLanguage, type SiteLocale as Locale } from "@/i18n/config";

/** Server-to-API address. API_INTERNAL_URL lets a deployment use a private network address. */
export const API_BASE = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

/**
 * The server refreshes in the background about once a minute (`revalidate`); never older than an
 * hour. That is the safety net: an admin save expires the affected tags at once (app/api/revalidate). `stale` (how long a browser may reuse it) must stay at 5 minutes or more: Next.js leaves
 * shorter-lived entries out of the shared page shell and then treats reading them like reading the
 * URL, which blocks metadata ("encountered URL data in generateMetadata()").
 */
const LIFE = { stale: 300, revalidate: 60, expire: 3600 } as const;
const TIMEOUT_MS = 8000;

/** `null` = the API answered 404; `undefined` = failed (unreachable, error status, bad JSON). */
async function getJson<T>(path: string): Promise<T | null | undefined> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    return (await res.json()) as T;
  } catch {
    return undefined;
  }
}

const UNREACHABLE = "The content server can't be reached.";

/**
 * During `next build` an error inside a cached function fails the whole build, even when the caller
 * catches it. So at build time a failure still falls back to empty content (and the API being down
 * can't block a website deploy); at run time it throws, so a failed refresh keeps the last good copy.
 */
const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

class Unreachable extends Error {
  constructor() {
    super(UNREACHABLE);
  }
}

/** `getJson` for cached readers: a failure throws (see above); 404 stays `null`. */
async function getJsonOrThrow<T>(path: string): Promise<T | null> {
  const data = await getJson<T>(path);
  if (data === undefined) throw new Unreachable();
  return data;
}

/** Inside a cached reader: `fallback` at build time, a throw at run time (see BUILDING). */
async function orBuildFallback<T>(read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (BUILDING && error instanceof Unreachable) return fallback;
    throw error;
  }
}

async function getItems<T>(path: string): Promise<T[]> {
  const data = await orBuildFallback(getJsonOrThrow<{ items?: T[] }>(path), null);
  return Array.isArray(data?.items) ? data.items : [];
}

/** Runs a cached reader; when it throws (API unreachable, no good copy yet) returns `fallback`. */
async function orFallback<T>(read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    unstable_rethrow(error);
    return fallback;
  }
}

export const getSettings = (locale: Locale) => orFallback(cachedSettings(locale), EMPTY_SETTINGS);
export const getServices = (locale: Locale) => orFallback(cachedServices(locale), []);
export const getTeam = (locale: Locale) => orFallback(cachedTeam(locale), []);
export const getTestimonials = (locale: Locale) => orFallback(cachedTestimonials(locale), []);
/** Approved visitor reviews, newest first (at most 30). Shown as written, so no locale. */
export const getReviews = () => orFallback(cachedReviews(), []);
/** The approved reviews the admin picked for the home page (at most 5), newest first. */
export const getHomeReviews = () => orFallback(cachedHomeReviews(), []);
export const getSlides = (locale: Locale) => orFallback(cachedSlides(locale), []);
/** Published projects, newest first, mapped for the website components. */
export const getProjects = (locale: Locale) => orFallback(cachedProjects(locale), []);
/** The two menus; `null` falls back to the built-in links. */
export const getNavigation = (locale: Locale) => orFallback(cachedNavigation(locale), null);
/** The contact form's visible fields and settings; `null` falls back to the built-in form. */
export const getContactForm = (locale: Locale) => orFallback(cachedContactForm(locale), null);
/** The request form's visible fields and settings; `null` falls back to the built-in form. */
export const getRequestForm = (locale: Locale) => orFallback(cachedRequestForm(locale), null);
/** Every indexable published address; `undefined` when the API failed. */
export const getSitemap = () => orFallback<SitemapEntry[] | undefined>(cachedSitemap(), undefined);

async function cachedSettings(locale: Locale): Promise<PublicSettings> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("settings");
  const data = await orBuildFallback(getJsonOrThrow<Partial<PublicSettings>>(`/api/public/settings?locale=${locale}`), null);
  if (!data) return EMPTY_SETTINGS;
  const merged = { ...EMPTY_SETTINGS };
  for (const key of Object.keys(EMPTY_SETTINGS) as (keyof PublicSettings)[]) {
    const value = data[key];
    if (value !== undefined && value !== null) (merged as Record<string, unknown>)[key] = value;
  }
  if (!merged.companyName) merged.companyName = EMPTY_SETTINGS.companyName;
  return merged;
}

async function cachedContactForm(locale: Locale): Promise<PublicContactForm | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("contact-form");
  const data = await orBuildFallback(getJsonOrThrow<Partial<PublicContactForm>>(`/api/public/contact-form?locale=${locale}`), null);
  if (!Array.isArray(data?.fields) || !data.fields.length) return null;
  return { fields: data.fields, settings: data.settings && typeof data.settings.accepting === "boolean" ? data.settings : null };
}

async function cachedRequestForm(locale: Locale): Promise<PublicRequestForm | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("request-form");
  const data = await orBuildFallback(getJsonOrThrow<Partial<PublicRequestForm>>(`/api/public/request-form?locale=${locale}`), null);
  if (!Array.isArray(data?.fields) || !data.fields.length) return null;
  return { fields: data.fields, settings: data.settings && typeof data.settings.accepting === "boolean" ? data.settings : null };
}

async function cachedServices(locale: Locale): Promise<PublicService[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("services");
  return getItems<PublicService>(`/api/public/services?locale=${locale}`);
}

/** One visible service: `null` when it doesn't exist, `undefined` when the API failed. */
export const getService = (slug: string, locale: Locale) =>
  orFallback<PublicService | null | undefined>(cachedService(slug, locale), undefined);

/**
 * Its own entry per address, read from the API and not through cachedServices: the site layout puts
 * that list in the prerendered shell of /services/[slug], and the first visit to a service added
 * since would be answered from the shell's old list, as not found and "noindex".
 */
async function cachedService(slug: string, locale: Locale): Promise<PublicService | null | undefined> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("services");
  if (!SLUG_RE.test(slug)) return null;
  const data = await orBuildFallback<{ items?: PublicService[] } | null | undefined>(getJsonOrThrow(`/api/public/services?locale=${locale}`), undefined);
  return data && (data.items?.find((s) => s.slug === slug) ?? null);
}

async function cachedTeam(locale: Locale): Promise<PublicTeamMember[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("team");
  return getItems<PublicTeamMember>(`/api/public/team?locale=${locale}`);
}

async function cachedTestimonials(locale: Locale): Promise<PublicTestimonial[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("testimonials");
  return getItems<PublicTestimonial>(`/api/public/testimonials?locale=${locale}`);
}

async function cachedReviews(): Promise<PublicReview[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("reviews");
  return getItems<PublicReview>("/api/public/reviews");
}

async function cachedHomeReviews(): Promise<PublicReview[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("reviews");
  return getItems<PublicReview>("/api/public/reviews?home=1");
}

async function cachedSlides(locale: Locale): Promise<PublicSlide[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("slides");
  const slides = await getItems<PublicSlide>(`/api/public/slides?locale=${locale}`);
  return slides.map((s) => ({ ...s, cta: s.cta && isSafeLink(s.cta.href) ? s.cta : null }));
}

async function cachedProjects(locale: Locale): Promise<Project[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("projects");
  return (await getItems<ProjectCard>(`/api/public/projects?locale=${locale}`)).map(toProject);
}

export type ProjectWithSeo = ProjectDetail & { seo?: PublicSeo };

/** One published project: `null` when it doesn't exist, `undefined` when the API failed. */
export const getProject = (slug: string, locale: Locale) =>
  orFallback<ProjectWithSeo | null | undefined>(cachedProject(slug, locale), undefined);

async function cachedProject(slug: string, locale: Locale): Promise<ProjectWithSeo | null | undefined> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("projects", `project:${slug}`);
  if (!SLUG_RE.test(slug)) return null;
  return orBuildFallback<ProjectWithSeo | null | undefined>(getJsonOrThrow(`/api/public/projects/${slug}?locale=${locale}`), undefined);
}

export type PageWithSeo = PublicPage & { seo?: PublicSeo };

/**
 * One page built in the admin panel (or a fixed page's record). Cached like everything else and
 * expired the moment an admin saves (app/api/revalidate). `null` = no such published page.
 * Throws when the API can't be reached, so a failed refresh keeps the last good copy instead of
 * saving the failure in its place.
 */
export async function getPage(slug: string, locale: Locale): Promise<PageWithSeo | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("pages", `page:${slug}`);
  if (!SLUG_RE.test(slug)) return null;
  return getJsonOrThrow<PageWithSeo>(`/api/public/pages/${slug}?locale=${locale}`);
}

/**
 * `getPage` for the page route: `undefined` when the API failed and no copy exists yet.
 * `cache` shares one read between generateMetadata and the page in the same request.
 */
export const fetchPage = cache(function fetchPage(slug: string, locale: Locale): Promise<PageWithSeo | null | undefined> {
  return orFallback<PageWithSeo | null | undefined>(getPage(slug, locale), undefined);
});

/**
 * Search fields of a page record (the fixed pages have one too: home, services, projects…).
 * A separate entry from `getPage`: metadata is built ahead (see BUILDING) while page content is
 * read at request time, and a build-time fallback must never stand in for the page itself.
 */
export const getPageSeo = (slug: string, locale: Locale) => orFallback(cachedPageSeo(slug, locale), null);

async function cachedPageSeo(slug: string, locale: Locale): Promise<PublicSeo | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("pages", `page:${slug}`);
  if (!SLUG_RE.test(slug)) return null;
  const page = await orBuildFallback(getJsonOrThrow<PageWithSeo>(`/api/public/pages/${slug}?locale=${locale}`), null);
  return page?.seo ?? null;
}

async function cachedNavigation(locale: Locale): Promise<Menus | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("navigation");
  const data = await orBuildFallback(getJsonOrThrow<Menus>(`/api/public/navigation?locale=${locale}`), null);
  if (!data || !Array.isArray(data.header) || !Array.isArray(data.footer)) return null;
  return { header: data.header.filter((l) => isSafeLink(l.href)), footer: data.footer.filter((l) => isSafeLink(l.href)) };
}

async function cachedSitemap(): Promise<SitemapEntry[] | undefined> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("sitemap", "pages", "projects", "services");
  const data = await orBuildFallback(getJsonOrThrow<{ items?: SitemapEntry[] }>("/api/public/sitemap"), null);
  return Array.isArray(data?.items) ? data.items : undefined;
}

/** The languages the admin added and switched on (the language menu, routing, hreflang). */
export const getAddedLanguages = () => orFallback(cachedAddedLanguages(), []);

async function cachedAddedLanguages(): Promise<AddedLanguage[]> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("languages");
  const items = await getItems<AddedLanguage>("/api/public/languages");
  return items.filter((l) => LOCALE_CODE.test(l.code) && !hasLocale(l.code) && hasLocale(l.baseLocale));
}

export type AddedLanguageDetail = AddedLanguage & { uiStrings: Record<string, string> };

/** One added language with its interface texts; `null` when there is no such switched-on language. */
export const getAddedLanguage = (code: string) => orFallback(cachedAddedLanguage(code), null);

async function cachedAddedLanguage(code: string): Promise<AddedLanguageDetail | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("languages");
  if (!LOCALE_CODE.test(code) || hasLocale(code)) return null;
  const data = await orBuildFallback(getJsonOrThrow<AddedLanguageDetail>(`/api/public/languages/${code}`), null);
  if (!data || !hasLocale(data.baseLocale)) return null;
  return { ...data, uiStrings: data.uiStrings && typeof data.uiStrings === "object" ? data.uiStrings : {} };
}
