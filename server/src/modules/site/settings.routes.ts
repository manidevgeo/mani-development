import { Router } from "express";
import { z } from "zod";
import type { Config } from "../../config/env.js";
import type { MediaAsset, PrismaClient, SiteSettings } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { parse } from "../../lib/validate.js";
import { assertReadyImages, localeQuery, optionalText } from "../content/fields.js";
import { pick, toImage } from "../media/media.serialize.js";

/** The single site-settings row (docs/API_CONTRACTS.md §6.4, docs/DATABASE_DESIGN.md §3.8). */

/** "" switches a feature off; anything else must match the format. */
const emptyOr = (rule: z.ZodString) => z.union([z.literal(""), rule]).default("");

const MAP_HOSTS = new Set(["maps.google.com", "www.google.com", "google.com", "maps.app.goo.gl", "goo.gl"]);
const isGoogleMapsUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !MAP_HOSTS.has(url.hostname)) return false;
    if (url.hostname === "maps.google.com" || url.hostname === "maps.app.goo.gl") return true;
    return url.pathname.startsWith("/maps");
  } catch {
    return false;
  }
};

const socialUrl = emptyOr(z.string().trim().max(300).regex(/^https?:\/\/[^\s/]+\.[^\s]+$/, "invalid_url"));

/** A logo size in percent of the standard one; the bounds keep it legible and inside the header. */
export const LOGO_SCALE = { min: 60, max: 150 } as const;
const logoScale = z.number().int().min(LOGO_SCALE.min).max(LOGO_SCALE.max).default(100);

/** At most this many offices besides the main one. */
export const MAX_LOCATIONS = 20;

/** One more office on the map. Its marker stands on its coordinates, so an address alone is not enough. */
const locationInput = z
  .strictObject({
    id: z.uuid(),
    nameKa: z.string().trim().min(1).max(80),
    nameEn: optionalText(80),
    nameRu: optionalText(80),
    addressKa: z.string().trim().max(200).default(""),
    addressEn: optionalText(200),
    addressRu: optionalText(200),
    mapUrl: emptyOr(z.string().trim().max(500).refine(isGoogleMapsUrl, { message: "not_google_maps" })),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  });
export type Location = z.output<typeof locationInput>;

/** The stored list, checked again; one that can't be read is left out. */
const readLocations = (stored: unknown): Location[] =>
  (Array.isArray(stored) ? stored : []).flatMap((item) => {
    const parsed = locationInput.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

const settingsInput = z.strictObject({
  companyName: z.string().trim().min(2).max(24),
  taglineKa: z.string().trim().max(40),
  taglineEn: optionalText(40),
  taglineRu: optionalText(40),
  email: z.email().max(254),
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^[\d\s+()-]+$/, "invalid_phone")
    .refine((v) => v.replace(/\D/g, "").length >= 7, { message: "invalid_phone" }),
  addressKa: z.string().trim().min(5).max(200),
  addressEn: optionalText(200),
  addressRu: optionalText(200),
  hoursKa: z.string().trim().max(100),
  hoursEn: optionalText(100),
  hoursRu: optionalText(100),
  instagramUrl: socialUrl,
  linkedinUrl: socialUrl,
  facebookUrl: socialUrl,
  behanceUrl: socialUrl,
  whatsappNumber: emptyOr(z.string().trim().regex(/^\d{8,15}$/, "invalid_whatsapp")),
  messengerUsername: emptyOr(z.string().trim().max(100).regex(/^[A-Za-z0-9.]+$/, "invalid_username")),
  mapUrl: emptyOr(z.string().trim().max(500).refine(isGoogleMapsUrl, { message: "not_google_maps" })),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  // Left out (an older admin panel) = unchanged.
  locations: z
    .array(locationInput)
    .max(MAX_LOCATIONS)
    .refine((list) => new Set(list.map((l) => l.id)).size === list.length, { message: "duplicate_id" })
    .optional(),
  defaultSeoDescriptionKa: z.string().trim().max(300).default(""),
  defaultSeoDescriptionEn: optionalText(300),
  defaultSeoDescriptionRu: optionalText(300),
  defaultOgImageId: z.uuid().nullable().default(null),
  googleSiteVerification: emptyOr(z.string().trim().max(100).regex(/^[A-Za-z0-9_-]+$/, "invalid_token")),
  gtmContainerId: emptyOr(z.string().trim().max(20).regex(/^GTM-[A-Z0-9]+$/, "invalid_gtm_id")),
  // The logo: the client's own files (null = the official logo) and its size, in percent.
  logoOnLightId: z.uuid().nullable().default(null),
  logoOnDarkId: z.uuid().nullable().default(null),
  headerLogoScale: logoScale,
  footerLogoScale: logoScale,
});

/** What of the settings stands on the pages themselves: all that people without the admin panel may change. */
const ON_THE_PAGE = ["phone", "email", "addressKa", "addressEn", "addressRu", "hoursKa", "hoursEn", "hoursRu", "locations", "logoOnDarkId"] as const;

type Row = SiteSettings & { defaultOgImage: MediaAsset | null; logoOnLight: MediaAsset | null; logoOnDark: MediaAsset | null };
const include = { defaultOgImage: true, logoOnLight: true, logoOnDark: true } as const;
const load = (prisma: PrismaClient) => prisma.siteSettings.findUniqueOrThrow({ where: { id: 1 }, include });

const toAdmin = (s: Row, config: Config) => {
  const {
    defaultOgImage,
    logoOnLight,
    logoOnDark,
    latitude,
    longitude,
    updatedAt,
    // Edited in Admin › Reviews (reviews.routes.ts), not with the other settings.
    reviewThanksTitleKa: _tk,
    reviewThanksTitleEn: _te,
    reviewThanksTitleRu: _tr,
    reviewThanksBodyKa: _bk,
    reviewThanksBodyEn: _be,
    reviewThanksBodyRu: _br,
    ...rest
  } = s;
  return {
    ...rest,
    id: undefined,
    latitude: latitude === null ? null : Number(latitude),
    longitude: longitude === null ? null : Number(longitude),
    locations: readLocations(rest.locations),
    defaultOgImage: defaultOgImage ? toImage(defaultOgImage, config) : null,
    logoOnLight: logoOnLight ? toImage(logoOnLight, config) : null,
    logoOnDark: logoOnDark ? toImage(logoOnDark, config) : null,
    updatedAt: updatedAt.toISOString(),
  };
};

export function adminSettingsRoutes({ config, prisma }: { config: Config; prisma: PrismaClient }) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json(toAdmin(await load(prisma), config));
  });

  router.put("/", async (req, res) => {
    const input = parse(settingsInput, req.body);
    await assertReadyImages(prisma, [input.defaultOgImageId, input.logoOnLightId, input.logoOnDarkId].filter((id): id is string => !!id));
    let data: Partial<typeof input> = input;
    if (req.session!.user.role.siteOnly) {
      data = Object.fromEntries(ON_THE_PAGE.map((key) => [key, input[key]]));
      // Locations are added, deleted and moved in the admin panel; on the page only their texts change.
      const sent = new Map(input.locations?.map((l) => [l.id, l]));
      data.locations = readLocations((await load(prisma)).locations).map((l) => {
        const text = sent.get(l.id);
        return text ? { ...text, mapUrl: l.mapUrl, latitude: l.latitude, longitude: l.longitude } : l;
      });
    }
    await prisma.siteSettings.update({ where: { id: 1 }, data });
    await recordActivity(prisma, { kind: "settings", message: "Site settings updated", actorId: req.session!.user.id });
    res.json(toAdmin(await load(prisma), config));
  });

  return router;
}

/** Everything the website needs to render; none of it is secret (contract §6.4). */
export function publicSettingsRoutes({ config, prisma }: { config: Config; prisma: PrismaClient }) {
  const router = Router();
  router.get("/", async (req, res) => {
    const { locale } = parse(localeQuery, req.query);
    const s = await load(prisma);
    res.json({
      companyName: s.companyName,
      tagline: pick(s.taglineKa, s.taglineEn, s.taglineRu, locale),
      email: s.email,
      phone: s.phone,
      address: pick(s.addressKa, s.addressEn, s.addressRu, locale),
      hours: pick(s.hoursKa, s.hoursEn, s.hoursRu, locale),
      instagramUrl: s.instagramUrl,
      linkedinUrl: s.linkedinUrl,
      facebookUrl: s.facebookUrl,
      behanceUrl: s.behanceUrl,
      whatsappNumber: s.whatsappNumber,
      messengerUsername: s.messengerUsername,
      mapUrl: s.mapUrl,
      latitude: s.latitude === null ? null : Number(s.latitude),
      longitude: s.longitude === null ? null : Number(s.longitude),
      locations: readLocations(s.locations).map((l) => ({
        id: l.id,
        name: pick(l.nameKa, l.nameEn, l.nameRu, locale),
        address: pick(l.addressKa, l.addressEn, l.addressRu, locale),
        mapUrl: l.mapUrl,
        latitude: l.latitude,
        longitude: l.longitude,
      })),
      defaultSeoDescription: pick(s.defaultSeoDescriptionKa, s.defaultSeoDescriptionEn, s.defaultSeoDescriptionRu, locale),
      defaultOgImage: s.defaultOgImage ? toImage(s.defaultOgImage, config, locale) : null,
      googleSiteVerification: s.googleSiteVerification,
      gtmContainerId: s.gtmContainerId,
      logoOnLight: s.logoOnLight ? toImage(s.logoOnLight, config, locale) : null,
      logoOnDark: s.logoOnDark ? toImage(s.logoOnDark, config, locale) : null,
      headerLogoScale: s.headerLogoScale,
      footerLogoScale: s.footerLogoScale,
      // In this language only, no fallback: "" = the website's own text in this language.
      reviewThanksTitle: { ka: s.reviewThanksTitleKa, en: s.reviewThanksTitleEn, ru: s.reviewThanksTitleRu }[locale],
      reviewThanksBody: { ka: s.reviewThanksBodyKa, en: s.reviewThanksBodyEn, ru: s.reviewThanksBodyRu }[locale],
    });
  });
  return router;
}
