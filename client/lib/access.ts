import type { AccessArea, AccessLevel, SessionRole } from "@/lib/api";

/**
 * What a role may do in each admin area (the same list as server/src/modules/access/permissions.ts,
 * which enforces it). Levels: no access, view only, can edit (which includes creating and deleting).
 * The Owner role may do everything, and only Owners manage people and roles.
 */
export const AREAS: {
  key: AccessArea;
  label: string;
  href: string;
  hint: string;
}[] = [
  {
    key: "projects",
    label: "Projects",
    href: "/admin/projects",
    hint: "Projects, their photos and progress",
  },
  {
    key: "pages",
    label: "Pages",
    href: "/admin/pages",
    hint: "Website pages and the in-page editor",
  },
  {
    key: "slider",
    label: "Slides",
    href: "/admin/slider",
    hint: "Photo slides for the Slides page section",
  },
  {
    key: "navigation",
    label: "Menus",
    href: "/admin/navigation",
    hint: "Header and footer menus",
  },
  {
    key: "services",
    label: "Services",
    href: "/admin/services",
    hint: "The services list",
  },
  {
    key: "inquiries",
    label: "Inquiries",
    href: "/admin/inquiries",
    hint: "Messages from the contact form",
  },
  {
    key: "testimonials",
    label: "Testimonials",
    href: "/admin/testimonials",
    hint: "Client quotes",
  },
  {
    key: "reviews",
    label: "Reviews",
    href: "/admin/reviews",
    hint: "Reviews visitors send",
  },
  { key: "team", label: "Team", href: "/admin/team", hint: "Team members" },
  {
    key: "media",
    label: "Media",
    href: "/admin/media",
    hint: "The photo library (editors can always pick and upload photos)",
  },
  {
    key: "redirects",
    label: "Redirects",
    href: "/admin/redirects",
    hint: "Old addresses forwarded to new ones",
  },
  {
    key: "settings",
    label: "Settings",
    href: "/admin/settings",
    hint: "Company details, logo, chat buttons, search engines",
  },
];

export const LEVELS: { value: AccessLevel; label: string }[] = [
  { value: "none", label: "No access" },
  { value: "view", label: "View only" },
  { value: "edit", label: "Can edit" },
];

const RANK: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2 };

/** Whether the role reaches `level` in `area`. */
export const can = (
  role: SessionRole | undefined | null,
  area: AccessArea,
  level: Exclude<AccessLevel, "none"> = "view",
) => !!role && RANK[role.permissions[area]] >= RANK[level];

/** Areas whose editors pick and upload photos: they may use the media library too. */
const CONTENT_AREAS: AccessArea[] = [
  "projects",
  "pages",
  "slider",
  "services",
  "team",
  "settings",
];
export const canUseMedia = (role: SessionRole | undefined | null) =>
  !!role && CONTENT_AREAS.some((a) => can(role, a, "edit"));

/** Where an admin address belongs: an area, the Owner-only people page, or everyone's pages. */
export function areaOfPath(pathname: string): AccessArea | "owner" | null {
  if (pathname === "/admin/users" || pathname.startsWith("/admin/users/"))
    return "owner";
  // Added languages change the whole website: they belong to the settings area (as in the API).
  if (pathname === "/admin/languages" || pathname.startsWith("/admin/languages/"))
    return "settings";
  // Who is emailed about what belongs to the settings area too (as in the API).
  if (pathname === "/admin/email-notifications" || pathname.startsWith("/admin/email-notifications/"))
    return "settings";
  const found = AREAS.find(
    (a) => pathname === a.href || pathname.startsWith(`${a.href}/`),
  );
  return found?.key ?? null;
}

/** The level the role has on the page at `pathname` ("edit" for pages everyone may use). */
export function levelAt(role: SessionRole, pathname: string): AccessLevel {
  const area = areaOfPath(pathname);
  if (area === null) return "edit";
  if (area === "owner") return role.isOwner ? "edit" : "none";
  return role.permissions[area];
}
