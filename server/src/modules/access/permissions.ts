import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../lib/errors.js";

/**
 * What a signed-in person may do in the admin panel. Each role gives every admin area one level:
 * no access, view only, or can edit (which includes creating and deleting). The Owner role may do
 * everything, and only Owners manage people and roles, so nobody can give themselves more rights.
 *
 * The same list (keys, names, order) is in client/lib/access.ts.
 */
export const AREAS = [
  "projects",
  "pages",
  "slider",
  "navigation",
  "services",
  "inquiries",
  "testimonials",
  "reviews",
  "team",
  "media",
  "redirects",
  "settings",
] as const;
export type Area = (typeof AREAS)[number];

export const LEVELS = ["none", "view", "edit"] as const;
export type Level = (typeof LEVELS)[number];

const RANK: Record<Level, number> = { none: 0, view: 1, edit: 2 };

/** The fixed id of the Owner role (inserted by the admin_roles migration). */
export const OWNER_ROLE_ID = "01a23c00-0000-7000-8000-000000000001";

export type Permissions = Record<Area, Level>;
export type SessionRole = { id: string; name: string; isOwner: boolean; /** Edits the website itself ("Edit page") and has no admin panel. */ siteOnly: boolean; permissions: Permissions };

/** Areas with the content editors that pick and upload photos (so they may use the media library). */
const CONTENT_AREAS: Area[] = ["projects", "pages", "slider", "services", "team", "settings"];

/** A role's permissions as sent by the admin: every area must be given, with a known level. */
export const permissionsInput = z.strictObject(Object.fromEntries(AREAS.map((a) => [a, z.enum(LEVELS)])) as Record<Area, z.ZodEnum<{ none: "none"; view: "view"; edit: "edit" }>>);

/** Reads a stored permissions value; anything missing or unknown counts as no access. */
export function readPermissions(stored: unknown): Permissions {
  const source = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  return Object.fromEntries(AREAS.map((a) => [a, LEVELS.includes(source[a] as Level) ? (source[a] as Level) : "none"])) as Permissions;
}

export const fullPermissions = (): Permissions => Object.fromEntries(AREAS.map((a) => [a, "edit"])) as Permissions;

/** Everything the edit page changes, for the people who have only that. */
const SITE_AREAS: Area[] = ["pages", "slider", "navigation", "services", "testimonials", "team", "settings"];
export const sitePermissions = (): Permissions => Object.fromEntries(AREAS.map((a) => [a, SITE_AREAS.includes(a) ? "edit" : "none"])) as Permissions;

export function toSessionRole(role: { id: string; name: string; isOwner: boolean; siteOnly: boolean; permissions: unknown }): SessionRole {
  const siteOnly = role.siteOnly && !role.isOwner;
  return {
    id: role.id,
    name: role.name,
    isOwner: role.isOwner,
    siteOnly,
    permissions: role.isOwner ? fullPermissions() : siteOnly ? sitePermissions() : readPermissions(role.permissions),
  };
}

/** Whether the role reaches `level` in `area`. */
export const can = (role: SessionRole, area: Area, level: Exclude<Level, "none">) => RANK[role.permissions[area]] >= RANK[level];

/** Reads need "view", everything else "edit". */
const levelFor = (method: string): "view" | "edit" => (method === "GET" || method === "HEAD" ? "view" : "edit");

const AREA_NAMES: Record<Area, string> = {
  projects: "Projects",
  pages: "Pages",
  slider: "Homepage slider",
  navigation: "Menus",
  services: "Services",
  inquiries: "Inquiries",
  testimonials: "Testimonials",
  reviews: "Reviews",
  team: "Team",
  media: "Media",
  redirects: "Redirects",
  settings: "Settings",
};

export const forbidden = (message: string) => new AppError(403, "FORBIDDEN", message);
const refused = (area: Area, level: "view" | "edit") =>
  forbidden(level === "view" ? `Your role has no access to ${AREA_NAMES[area]}.` : `Your role can only view ${AREA_NAMES[area]}, not change it.`);

const roleOf = (req: Request): SessionRole => req.session!.user.role;

/**
 * Guards one area's routes: reads need "view", changes need "edit". `alsoReadableWith` lets the
 * people of other areas read it too (a testimonial editor picks the project it belongs to).
 */
export function requireArea(area: Area, { alsoReadableWith = [] as Area[] } = {}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = roleOf(req);
    const level = levelFor(req.method);
    const allowed = can(role, area, level) || (level === "view" && alsoReadableWith.some((other) => can(role, other, "view")));
    if (!allowed) throw refused(area, level);
    next();
  };
}

/**
 * The media library: anyone who edits content may browse it and upload photos (the photo pickers
 * in those editors); renaming, re-describing and deleting photos needs "edit" on Media itself.
 */
export function requireMediaAccess() {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = roleOf(req);
    const editsContent = CONTENT_AREAS.some((a) => can(role, a, "edit"));
    const level = levelFor(req.method);
    // Uploading is a POST (start, then complete); changing or deleting a photo is PATCH or DELETE.
    const isUpload = req.method === "POST";
    const allowed = can(role, "media", level) || (editsContent && (level === "view" || isUpload));
    if (!allowed) throw refused("media", level);
    next();
  };
}

/** Areas with texts of the website, each shown in every language in its editors. */
const TEXT_AREAS: Area[] = ["projects", "pages", "slider", "navigation", "services", "inquiries", "testimonials", "reviews", "team", "media", "settings"];

/**
 * The added languages' texts beside the others in the editors: whoever sees any of them may read the
 * translations, and whoever edits any may write them. Looking up is a POST (the texts are long).
 */
export function requireTranslationAccess() {
  return (req: Request, _res: Response, next: NextFunction) => {
    const level = req.method === "POST" && req.path === "/lookup" ? "view" : levelFor(req.method);
    if (!TEXT_AREAS.some((a) => can(roleOf(req), a, level))) {
      throw forbidden(level === "view" ? "Your role has no access to the website's texts." : "Your role can't change the website's texts.");
    }
    next();
  };
}

const ID = "[0-9a-fA-F-]{36}";
/** What the edit page sends and reads (client/components/live-edit), relative to /api/admin. */
const EDIT_PAGE: Record<string, RegExp[]> = {
  GET: [/^\/(pages|services|team|slides|testimonials|navigation|settings|site-look|languages|translations|media|ping)\/?$/, new RegExp(`^/pages/${ID}(/original|/versions(/${ID})?)?$`)],
  PUT: [/^\/(services|team)\/order$/, new RegExp(`^/(pages|services|team|slides|testimonials|navigation)/${ID}$`), /^\/(settings|translations)$/],
  PATCH: [/^\/site-look$/, /^\/languages\/[a-z]{2,3}$/],
  POST: [/^\/translations\/lookup$/, /^\/media\/uploads$/, new RegExp(`^/media/${ID}/[a-z]+$`)],
};

/**
 * Keeps people who work only on the website to what its "Edit page" button does: they change what is
 * there and its order, and never create or delete anything or read the rest of the admin panel.
 */
export function limitToEditPage() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!roleOf(req).siteOnly) return next();
    const method = req.method === "HEAD" ? "GET" : req.method;
    if (!EDIT_PAGE[method]?.some((rule) => rule.test(req.path))) throw forbidden("Your role edits the website with the Edit page button only.");
    // Of a language, only its wording is on the page.
    if (method === "PATCH" && req.path.startsWith("/languages/") && Object.keys((req.body ?? {}) as object).some((key) => key !== "uiStrings")) {
      throw forbidden("Your role edits the website with the Edit page button only.");
    }
    next();
  };
}

/** People and roles: Owners only. */
export function requireOwner() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!roleOf(req).isOwner) throw forbidden("Only an Owner can manage people and roles.");
    next();
  };
}

/** Which area an activity-log entry belongs to, so the list only shows what the reader may see. */
export function areaOfActivity(kind: string): Area | "owner" | null {
  switch (kind) {
    case "project":
      return "projects";
    case "page":
      return "pages";
    case "slide":
      return "slider";
    case "navigation":
      return "navigation";
    case "service":
      return "services";
    case "inquiry":
      return "inquiries";
    case "testimonial":
      return "testimonials";
    case "review":
      return "reviews";
    case "team":
      return "team";
    case "media":
      return "media";
    case "redirect":
      return "redirects";
    case "settings":
      return "settings";
    // Sign-ins, people and roles: Owners only.
    case "auth":
      return "owner";
    default:
      return null;
  }
}
