import type { InquiryStatus, MediaCategory, ProjectCategory, ProjectStatus } from "./types";

// Locale-independent formatting (admin) so server and client markup always match.
// Public pages use the translated formatters in i18n/format.ts. The admin passes its translator
// (useT()) to formatDate and timeAgo, and shows the labels below with t(…); English otherwise.

type Translate = (text: string, vars?: Record<string, string | number>) => string;
/** Marks an English text for the admin's translations (i18n/admin/index.ts). */
const msg = (text: string) => text;
const english: Translate = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(msg);

function parts(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), day: d.getUTCDate() };
}

/** UTC year / month index / day of an ISO date, or null. Used by the localized formatters in `i18n/format`. */
export function utcParts(iso?: string) {
  return iso ? parts(iso) : null;
}

/** "18 Nov 2026" */
export function formatDate(iso?: string, t: Translate = english) {
  const p = iso ? parts(iso) : null;
  return p ? `${p.day} ${t(MONTHS[p.m]!)} ${p.y}` : "—";
}

/** Relative time for admin views. Only call from client-rendered UI (it reads the clock). */
export function timeAgo(iso: string, now: number, t: Translate = english) {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.round(diff / 60000);
  if (min < 1) return t("just now");
  if (min < 60) return t("{count} min ago", { count: min });
  const h = Math.round(min / 60);
  if (h < 24) return t("{count} h ago", { count: h });
  const d = Math.round(h / 24);
  if (d < 30) return t("{count} d ago", { count: d });
  return formatDate(iso, t);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Georgian national romanization (same table as server/src/lib/slug.ts). */
const GEORGIAN_TO_LATIN: Record<string, string> = {
  ა: "a", ბ: "b", გ: "g", დ: "d", ე: "e", ვ: "v", ზ: "z", თ: "t", ი: "i", კ: "k", ლ: "l",
  მ: "m", ნ: "n", ო: "o", პ: "p", ჟ: "zh", რ: "r", ს: "s", ტ: "t", უ: "u", ფ: "p", ქ: "k",
  ღ: "gh", ყ: "q", შ: "sh", ჩ: "ch", ც: "ts", ძ: "dz", წ: "ts", ჭ: "ch", ხ: "kh", ჯ: "j", ჰ: "h",
};

export const georgianToLatin = (text: string) => Array.from(text, (c) => GEORGIAN_TO_LATIN[c] ?? c).join("");

export function slugify(input: string) {
  return georgianToLatin(input.toLowerCase())
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const CATEGORY_LABEL: Record<ProjectCategory, string> = {
  residential: msg("Private houses"),
  apartments: msg("Apartments"),
  commercial: msg("Commercial"),
  hospitality: msg("Hospitality"),
  renovation: msg("Renovation"),
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: msg("In planning"),
  "in-progress": msg("Under construction"),
  completed: msg("Completed"),
  "on-hold": msg("On hold"),
};

export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  new: msg("New"),
  "in-progress": msg("In progress"),
  resolved: msg("Resolved"),
};

export const MEDIA_CATEGORY_LABEL: Record<MediaCategory, string> = {
  exterior: msg("Exterior"),
  interior: msg("Interior"),
  construction: msg("Construction"),
  team: msg("Team"),
  uploads: msg("Uploads"),
};

/** Number of project-page construction stages (labels: projects:detail.stages). */
export const PROJECT_STAGE_COUNT = 5;

/** Maps overall progress to the five public construction stages. */
export function stageState(progress: number, index: number): "done" | "active" | "upcoming" {
  const span = 100 / PROJECT_STAGE_COUNT;
  if (progress >= (index + 1) * span) return "done";
  if (progress > index * span) return "active";
  return "upcoming";
}

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
