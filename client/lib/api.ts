import type { ContactCardIcon, ContactCardSource, PublicContactCard } from "./contact-cards";
import type { PageStyle, SectionStyle } from "./style";

// Typed client for the MANI DEVELOPMENT API (server/docs/API_CONTRACTS.md).
// Browser-only for now: admin and sign-in requests carry the session cookie.

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

/** Fired on `window` when an admin request answers 401. */
export const UNAUTHENTICATED_EVENT = "mani:unauthenticated";

export type FieldIssue ={ code: string; minimum?: number; maximum?: number };
export type FieldErrors = Record<string, FieldIssue[]>;

export class ApiError extends Error {
  // Plain fields, not constructor parameter properties: Node runs the unit tests by stripping types,
  // and stripping can't handle parameter properties.
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: FieldErrors;

  constructor(status: number, code: string, message: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

// ─── Messages for the admin ───
// In English here; the admin panel registers its translator (components/admin/i18n.tsx), so they show
// in the admin's language. Messages from the server go through it too (i18n/admin/*/server.json).

type MessageTranslator = (text: string, vars?: Record<string, string | number>) => string;
const fill: MessageTranslator = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text);
let tr: MessageTranslator = fill;

/** Called once by the admin's i18n module. */
export function setMessageTranslator(translate: MessageTranslator) {
  tr = translate;
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; signal?: AbortSignal };

export async function api<T>(path: string, { method = "GET", body, signal }: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      // The session cookie goes only to the admin and sign-in routes; public routes don't allow
      // credentialed requests (CORS), and don't need them.
      credentials: /^\/api\/(auth|admin)(\/|$|\?)/.test(path) ? "include" : "omit",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "NETWORK", tr("Can't reach the server. Is the API running?"));
  }
  if (res.status === 204 || res.status === 202) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    // The session ended on the server (idle timeout, password change elsewhere): tell the admin shell.
    if (res.status === 401 && path.startsWith("/api/admin") && typeof window !== "undefined") {
      window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT));
    }
    const err = (data as { error?: { code?: string; message?: string; details?: { fieldErrors?: FieldErrors } } } | null)?.error;
    // The server writes its messages in English; the admin sees them in its own language.
    throw new ApiError(res.status, err?.code ?? "UNKNOWN", err?.message ? tr(err.message) : tr("Request failed ({status}).", { status: res.status }), err?.details?.fieldErrors ?? {});
  }
  return data as T;
}

/** A readable sentence for one field issue (codes come from the server, see API_CONTRACTS §1). */
export function describeIssue(issue: FieldIssue): string {
  switch (issue.code) {
    case "too_small":
      if (issue.minimum !== undefined && issue.minimum < 1) return tr("Must be {minimum} or more.", { minimum: issue.minimum });
      return issue.minimum === 1 ? tr("Required.") : tr("At least {minimum} characters.", { minimum: issue.minimum ?? 1 });
    case "too_big":
      return tr("At most {maximum} characters.", { maximum: issue.maximum ?? 0 });
    case "too_short":
      return tr("Too short (at least 12 characters).");
    case "too_long":
      return tr("Too long (at most 128 characters).");
    case "same_as_email":
      return tr("Don't use your email address as the password.");
    case "too_common":
      return tr("This password is too common. Choose a harder one.");
    case "repeated_character":
      return tr("Don't repeat a single character.");
    case "required":
      return tr("Required.");
    case "invalid_phone":
      return tr("Enter a valid phone number (digits, spaces, + ( ) -).");
    case "invalid_whatsapp":
      return tr("Digits only, with the country code, e.g. 995555123456.");
    case "invalid_username":
      return tr("Letters, numbers and dots only.");
    case "not_google_maps":
      return tr("Paste a Google Maps link (https://maps.app.goo.gl/… or https://www.google.com/maps/…).");
    case "invalid_gtm_id":
      return tr("Should look like GTM-XXXXXXX.");
    case "invalid_token":
      return tr("Letters, numbers, - and _ only.");
    case "invalid_url":
      return tr("Use a full address starting with https://.");
    case "invalid_path":
      return tr("Use a site path starting with /, e.g. /old-page (no spaces, ? or #).");
    case "live_address":
      return tr("A live page or project uses this address. Only addresses that no longer exist can redirect.");
    case "same_as_from":
      return tr("Must be different from the old address.");
    case "redirects_on":
      return tr("This address already redirects elsewhere. Point to its final address instead.");
    case "page_or_link_required":
      return tr("Enter a link.");
    case "invalid_image":
      return tr("The file isn't a valid image.");
    case "reserved_slug":
      return tr("This address is reserved. Choose another.");
    case "before_start":
      return tr("Must be on or after the start date.");
    case "required_when_completed":
      return tr("Completed projects need a completion date.");
    case "must_be_100_when_completed":
      return tr("Completed projects must be at 100%.");
    case "button_needs_label_and_link":
      return tr("Give the button both a label and a link, or leave both empty.");
    case "unsafe_link":
      return tr("Use a link starting with https://, http://, mailto:, tel: or a site path like /contact.");
    case "menu_full":
      return tr("This menu already has 12 entries. Remove one first.");
    case "unsupported_embed":
      return tr("Paste the map's embed code from Google Maps (Share → Embed a map).");
    case "hero_first_on_home":
      return tr("The opening of the home page must stay first, shown, and only once.");
    case "hero_only_on_home":
      return tr("The home opening can only be on the home page.");
    case "unknown_restore_source":
      return tr("The loaded version belongs to another page. Open this page's history and load it again.");
    case "one_photo_only":
      return tr("Choose either an uploaded photo or the built-in one, not both.");
    case "unsupported_video":
      return tr("Paste a link to one YouTube or Vimeo video.");
    case "invalid_format":
      return tr("Invalid format.");
    case "invalid_type":
      return tr("Required.");
    case "unrecognized_key":
      return tr("Not allowed.");
    default:
      return tr("Invalid ({code}).", { code: issue.code });
  }
}

/** A short, friendly sentence for an API error (by its code), for toasts and banners. */
export function errorMessage(error: unknown, fallback = "Unexpected error. Please try again."): string {
  if (!(error instanceof ApiError)) return tr(error instanceof Error && error.message ? error.message : fallback);
  switch (error.code) {
    case "ORDER_MISMATCH":
      return tr("The list changed in another tab or by someone else. It has been reloaded; please try again.");
    case "SLIDE_LIMIT":
      return tr("The slider holds at most 8 slides. Delete one first.");
    case "MENU_FULL":
      return tr("This menu already has 12 items. Remove one first.");
    case "REDIRECT_EXISTS":
      return tr("That old address already redirects somewhere. Delete that redirect first.");
    case "ALREADY_IN_MENU":
      return tr("That page is already in this menu.");
    case "INVALID_REFERENCE":
      return tr(error.message || "A chosen item no longer exists. Reload and try again.");
    case "RATE_LIMITED":
      return tr("Too many requests. Please wait a few minutes and try again.");
    case "VALIDATION_FAILED":
      return tr("Check the highlighted fields.");
    default:
      return tr(error.message || fallback);
  }
}

/** Field errors as `{ field: "message" }`, plus a general message for errors without fields. */
export function errorsFrom(error: unknown): { fields: Record<string, string>; message: string } {
  if (!(error instanceof ApiError)) return { fields: {}, message: tr("Unexpected error. Please try again.") };
  const fields: Record<string, string> = {};
  for (const [key, issues] of Object.entries(error.fieldErrors)) {
    if (issues[0]) fields[key] = describeIssue(issues[0]);
  }
  if (error.code === "SLUG_TAKEN") fields.slug = tr("Another item already uses this address.");
  if (error.code === "REDIRECT_EXISTS") fields.fromPath = tr("This address already redirects somewhere.");
  return { fields, message: error.code === "VALIDATION_FAILED" ? tr(error.message) : errorMessage(error) };
}

/**
 * Field errors for a form, with list items folded onto their list (e.g. `featuresKa.3` →
 * `featuresKa`), so a form can show them under the one control that edits the list.
 */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  const { fields } = errorsFrom(error);
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(fields)) {
    const base = key.split(".")[0]!;
    const shown = key === base ? message : tr("Item {number}: {message}", { number: Number(key.split(".")[1]) + 1, message });
    out[base] ??= shown;
  }
  return out;
}

/** Fired on `window` after an admin change that other parts of the panel show (badge, bell). */
export const ADMIN_CHANGED_EVENT = "mani:admin-changed";
export function announceAdminChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ADMIN_CHANGED_EVENT));
}

/** Saves a whole-list order (`PUT …/order { ids }`); 409 ORDER_MISMATCH if the list is stale. */
export function saveOrder<T>(path: string, ids: string[], extra: Record<string, unknown> = {}) {
  return api<T>(`${path}/order`, { method: "PUT", body: { ...extra, ids } });
}

// ─── Shared shapes ──────────────────────────────────────────────────────────

export type ApiImage = { id: string; src: string; width: number; height: number; alt: string };
export type MediaAsset = ApiImage & {
  filename: string;
  bytes: number;
  mimeType: string;
  createdAt: string;
  altKa: string;
  altEn: string | null;
  altRu: string | null;
  category: "exterior" | "interior" | "construction" | "team" | "uploads";
};
/** A place that shows a photo (GET /api/admin/media/:id/usage). */
export type MediaUsage = { type: string; id: string; label: string; href: string };

export type ProjectCategory = "residential" | "apartments" | "commercial" | "hospitality" | "renovation";
export type ProjectStatus = "planning" | "in-progress" | "completed" | "on-hold";

export type SpecInput = { labelKa: string; labelEn?: string | null; labelRu?: string | null; valueKa: string; valueEn?: string | null; valueRu?: string | null };

type ProjectFields = {
  slug: string;
  titleKa: string;
  titleEn?: string | null;
  titleRu?: string | null;
  summaryKa: string;
  summaryEn?: string | null;
  summaryRu?: string | null;
  descriptionKa: string;
  descriptionEn?: string | null;
  descriptionRu?: string | null;
  locationKa: string;
  locationEn?: string | null;
  locationRu?: string | null;
  cityKa: string;
  cityEn?: string | null;
  cityRu?: string | null;
  category: ProjectCategory;
  status: ProjectStatus;
  progress: number;
  startDate: string;
  estimatedCompletion: string;
  completionDate: string | null;
  featured: boolean;
  architect: string;
  specs: SpecInput[];
  isPublished: boolean;
};

/** Search-engine overrides for a project or page (API_CONTRACTS §8.2); empty = use the record's own. */
export type SeoFields = {
  titleKa: string;
  titleEn: string | null;
  titleRu: string | null;
  descriptionKa: string;
  descriptionEn: string | null;
  descriptionRu: string | null;
  ogImageId: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
};

/** Quick changes from the projects list (`PATCH /api/admin/projects/:id`). */
export type ProjectPatch = { status?: ProjectStatus; progress?: number; featured?: boolean; isPublished?: boolean };

/** `seo` may be omitted on save to keep what is stored. */
export type ProjectInput = ProjectFields & { coverId: string; galleryIds: string[]; seo?: SeoFields };
export type AdminProject = ProjectFields & {
  id: string;
  /** Place in the website's project lists, 0 = first (set from the admin list). */
  position: number;
  seo?: SeoFields;
  cover: ApiImage;
  gallery: ApiImage[];
  publishedAt: string | null;
  updatedAt: string;
};

export type ProjectCard = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  location: string;
  city: string;
  category: ProjectCategory;
  status: ProjectStatus;
  progress: number;
  startDate: string;
  estimatedCompletion: string;
  completionDate: string | null;
  featured: boolean;
  cover: ApiImage;
  updatedAt: string;
};
export type ProjectDetail = ProjectCard & {
  description: string;
  architect: string;
  specs: { id: string; label: string; value: string }[];
  gallery: ApiImage[];
};

// ─── Rich text (ProseMirror JSON, restricted; API_CONTRACTS §8.1) ───────────

// The editor (Tiptap) may add a few harmless attributes (link target/rel/class, list start/type).
export type Mark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "link"; attrs: { href: string; target?: string | null; rel?: string | null; class?: string | null } };
export type TextNode = { type: "text"; text: string; marks?: Mark[] };
export type InlineNode = TextNode | { type: "hardBreak" };
export type Paragraph = { type: "paragraph"; content?: InlineNode[] };
export type BlockNode = Paragraph | BulletList | OrderedList | Blockquote;
export type ListItem = { type: "listItem"; content: BlockNode[] };
export type BulletList = { type: "bulletList"; content: ListItem[] };
export type OrderedList = { type: "orderedList"; attrs?: { start?: number | null; type?: string | null }; content: ListItem[] };
export type Blockquote = { type: "blockquote"; content: BlockNode[] };
export type RichTextDoc = { type: "doc"; content: BlockNode[] };

// ─── Pages ──────────────────────────────────────────────────────────────────

/** Optional on save; the API always returns the full style with defaults. */
export type BlockStyleInput = Partial<SectionStyle>;

export type CardInput = { titleKa: string; titleEn?: string | null; titleRu?: string | null; textKa?: string | null; textEn?: string | null; textRu?: string | null; mediaId?: string | null };

export type BlockInput = BlockInputBase & { style?: BlockStyleInput };

type BlockInputBase =
  | { type: "heading"; level: 2 | 3; textKa: string; textEn?: string | null; textRu?: string | null }
  | { type: "text"; docKa: RichTextDoc; docEn?: RichTextDoc | null; docRu?: RichTextDoc | null }
  | { type: "image"; mediaId: string; captionKa?: string | null; captionEn?: string | null; captionRu?: string | null }
  | {
      type: "banner";
      mediaId: string;
      titleKa: string;
      titleEn?: string | null;
      titleRu?: string | null;
      textKa?: string | null;
      textEn?: string | null;
      textRu?: string | null;
      buttonLabelKa?: string | null;
      buttonLabelEn?: string | null;
      buttonLabelRu?: string | null;
      buttonHref?: string | null;
    }
  | { type: "gallery"; mediaIds: string[] }
  | {
      type: "textImage";
      mediaId: string;
      imageSide: "left" | "right";
      titleKa?: string | null;
      titleEn?: string | null;
      titleRu?: string | null;
      docKa: RichTextDoc;
      docEn?: RichTextDoc | null;
      docRu?: RichTextDoc | null;
    }
  | { type: "cards"; titleKa?: string | null; titleEn?: string | null; titleRu?: string | null; items: CardInput[] }
  | ButtonBodyInput
  | ListBodyInput
  | {
      type: "quote";
      textKa: string;
      textEn?: string | null;
      textRu?: string | null;
      sourceKa?: string | null;
      sourceEn?: string | null;
      sourceRu?: string | null;
    }
  | { type: "divider"; variant: DividerVariant; size: Size3 }
  | { type: "video"; url: string; captionKa?: string | null; captionEn?: string | null; captionRu?: string | null }
  | { type: "embed"; url: string; titleKa: string; titleEn?: string | null; titleRu?: string | null; height: Size3 }
  | { type: "columns"; columns: { items: ElementInput[] }[] }
  | { type: "feature"; imageSide: "left" | "right"; mediaId?: string | null; imageKey?: string | null; imageAltKa?: string | null; imageAltEn?: string | null; imageAltRu?: string | null; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null; docKa: RichTextDoc; docEn?: RichTextDoc | null; docRu?: RichTextDoc | null; quoteKa?: string | null; quoteEn?: string | null; quoteRu?: string | null; quoteSourceKa?: string | null; quoteSourceEn?: string | null; quoteSourceRu?: string | null; look?: FeatureLook; points?: { titleKa: string; titleEn?: string | null; titleRu?: string | null; bodyKa: string; bodyEn?: string | null; bodyRu?: string | null }[]; stats?: { valueKa: string; valueEn?: string | null; valueRu?: string | null; labelKa: string; labelEn?: string | null; labelRu?: string | null }[]; linkLabelKa?: string | null; linkLabelEn?: string | null; linkLabelRu?: string | null; linkHref?: string | null }
  | { type: "points"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null; leadKa?: string | null; leadEn?: string | null; leadRu?: string | null; noteKa?: string | null; noteEn?: string | null; noteRu?: string | null; layout: PointsLayout; look: PointsLook; items: { titleKa: string; titleEn?: string | null; titleRu?: string | null; bodyKa: string; bodyEn?: string | null; bodyRu?: string | null; extraKa?: string | null; extraEn?: string | null; extraRu?: string | null }[] }
  | { type: "stats"; labelKa?: string | null; labelEn?: string | null; labelRu?: string | null; items: { valueKa: string; valueEn?: string | null; valueRu?: string | null; labelKa: string; labelEn?: string | null; labelRu?: string | null; noteKa?: string | null; noteEn?: string | null; noteRu?: string | null }[] }
  | { type: "steps"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null; marker: StepsMarker; items: { labelKa?: string | null; labelEn?: string | null; labelRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null; bodyKa?: string | null; bodyEn?: string | null; bodyRu?: string | null }[] }
  | { type: "faq"; titleKa: string; titleEn?: string | null; titleRu?: string | null; items: { qKa: string; qEn?: string | null; qRu?: string | null; aKa: string; aEn?: string | null; aRu?: string | null }[] }
  | { type: "team"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null }
  | { type: "servicesList" }
  | {
      type: "hero";
      /** The big gold line. All three left out = the brand's BUILT TO LAST; empty = no line. */
      taglineKa?: string | null;
      taglineEn?: string | null;
      taglineRu?: string | null;
      titleKa: string;
      titleEn?: string | null;
      titleRu?: string | null;
      leadKa?: string | null;
      leadEn?: string | null;
      leadRu?: string | null;
      primaryLabelKa?: string | null;
      primaryLabelEn?: string | null;
      primaryLabelRu?: string | null;
      primaryHref?: string | null;
      secondaryLabelKa?: string | null;
      secondaryLabelEn?: string | null;
      secondaryLabelRu?: string | null;
      secondaryHref?: string | null;
      facts: { labelKa: string; labelEn?: string | null; labelRu?: string | null; valueKa: string; valueEn?: string | null; valueRu?: string | null }[];
      /** The photos behind the opening, in order: uploaded and built-in ones (0–10); none = the built-in three. */
      photos?: ({ mediaId: string } | { imageKey: string })[];
      /** Older saves: uploaded photos only. */
      mediaIds?: string[];
    }
  | { type: "slider" }
  | { type: "servicesOverview"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null; leadKa?: string | null; leadEn?: string | null; leadRu?: string | null; linkLabelKa?: string | null; linkLabelEn?: string | null; linkLabelRu?: string | null; mediaId?: string | null; imageKey?: string | null; imageAltKa?: string | null; imageAltEn?: string | null; imageAltRu?: string | null }
  | { type: "featuredProjects"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null; titleKa: string; titleEn?: string | null; titleRu?: string | null }
  | { type: "testimonials"; eyebrowKa?: string | null; eyebrowEn?: string | null; eyebrowRu?: string | null }
  | { type: "reviews"; titleKa: string; titleEn?: string | null; titleRu?: string | null }
  | { type: "projectsExplorer" }
  | { type: "contact"; detailsLabelKa?: string | null; detailsLabelEn?: string | null; detailsLabelRu?: string | null; formTitleKa: string; formTitleEn?: string | null; formTitleRu?: string | null; /** Left out = one card per detail in Settings. */ cards?: ContactCardInput[]; /** Left out = shown. */ showMap?: boolean; showRequest?: boolean };

/** One card of the Contact page: a detail from Settings (empty fields show what Settings has) or the admin's own. */
export type ContactCardInput = {
  source: ContactCardSource;
  icon: ContactCardIcon;
  titleKa?: string | null;
  titleEn?: string | null;
  titleRu?: string | null;
  textKa?: string | null;
  textEn?: string | null;
  textRu?: string | null;
  linkHref?: string | null;
};

/** "story" = About's story; "teaser" = Home's About part, with points, figures and a link. */
export type FeatureLook = "story" | "teaser";

/**
 * Sections whose items come from the admin's own lists. The website draws them on the server
 * (components/sections/builtin/live.tsx); the live editor shows a placeholder card instead.
 */
export const LIVE_TYPES = ["team", "servicesList", "slider", "servicesOverview", "featuredProjects", "testimonials", "reviews", "projectsExplorer", "contact"] as const;
export type LiveType = (typeof LIVE_TYPES)[number];

export function isLiveType(type: string): type is LiveType {
  return (LIVE_TYPES as readonly string[]).includes(type);
}

export type PointsLayout = "side" | "stacked";
export type PointsLook = "tiles" | "ruled" | "cards";
export type StepsMarker = "number" | "label";
export type Size3 = "small" | "medium" | "large";
export type DividerVariant = "line" | "space";
export type ButtonLook = "primary" | "secondary" | "link";
export type ButtonItemInput = { labelKa: string; labelEn?: string | null; labelRu?: string | null; href: string; look: ButtonLook; newTab: boolean };
type ButtonBodyInput = { type: "button"; items: ButtonItemInput[] };
type ListBodyInput = { type: "list"; ordered: boolean; items: { textKa: string; textEn?: string | null; textRu?: string | null }[] };

/** One element inside a columns section: a simple section body without a look of its own. */
export type ElementInput =
  | Extract<BlockInputBase, { type: "heading" }>
  | Extract<BlockInputBase, { type: "text" }>
  | Extract<BlockInputBase, { type: "image" }>
  | ButtonBodyInput
  | ListBodyInput;

/** A column element as the admin API returns it (image elements carry their preview). */
export type AdminElement = Exclude<ElementInput, { type: "image" }> | (Extract<ElementInput, { type: "image" }> & { image: ApiImage | null });

/** Saved sections as the admin API returns them: the input fields, image previews and the full style. */
export type AdminBlock = AdminBlockBase & { style?: SectionStyle };

type AdminBlockBase =
  | ({ id: string } & Extract<BlockInputBase, { type: "heading" }>)
  | ({ id: string } & Extract<BlockInputBase, { type: "text" }>)
  | ({ id: string; image: ApiImage | null } & Extract<BlockInputBase, { type: "image" }>)
  | ({ id: string; image: ApiImage | null } & Extract<BlockInputBase, { type: "banner" }>)
  | ({ id: string; images: ApiImage[] } & Extract<BlockInputBase, { type: "gallery" }>)
  | ({ id: string; image: ApiImage | null } & Extract<BlockInputBase, { type: "textImage" }>)
  | ({ id: string } & Omit<Extract<BlockInputBase, { type: "cards" }>, "items"> & { items: (CardInput & { image: ApiImage | null })[] })
  | ({ id: string } & Extract<BlockInputBase, { type: "button" | "list" | "quote" | "divider" | "video" | "embed" | "points" | "stats" | "steps" | "faq" | "team" | "servicesList" | "slider" | "featuredProjects" | "testimonials" | "reviews" | "projectsExplorer" | "contact" }>)
  | ({ id: string; image: ApiImage | null } & Omit<Extract<BlockInputBase, { type: "feature" }>, "look" | "points" | "stats"> & Required<Pick<Extract<BlockInputBase, { type: "feature" }>, "look" | "points" | "stats">>)
  | ({ id: string; image: ApiImage | null } & Extract<BlockInputBase, { type: "servicesOverview" }>)
  // Older saves (before the opening had photos) come without them.
  | ({ id: string; images?: (ApiImage | { builtIn: string })[] } & Extract<BlockInputBase, { type: "hero" }>)
  | { id: string; type: "columns"; columns: { items: AdminElement[] }[] };

export type PageSummary = {
  id: string;
  kind: "system" | "custom";
  systemKey: string | null;
  slug: string;
  titleKa: string;
  titleEn: string | null;
  titleRu: string | null;
  isPublished: boolean;
  updatedAt: string;
  inHeader?: boolean;
  inFooter?: boolean;
};

export type MenuPlacement = { show: boolean; position?: number | null };
export type PageMenu = { labelKa?: string | null; labelEn?: string | null; labelRu?: string | null; header: MenuPlacement; footer: MenuPlacement };

export type AdminPage = PageSummary & {
  introKa: string;
  introEn: string | null;
  introRu: string | null;
  /** The small line above the heading. */
  eyebrowKa: string | null;
  eyebrowEn: string | null;
  eyebrowRu: string | null;
  /** The visible heading when it differs from the page title. */
  headlineKa: string | null;
  headlineEn: string | null;
  headlineRu: string | null;
  blocks: AdminBlock[];
  menu?: { labelKa: string | null; labelEn: string | null; labelRu: string | null; header: { show: boolean; position: number | null }; footer: { show: boolean; position: number | null } };
  style?: PageStyle;
  seo?: SeoFields;
};

export type PageInput = {
  slug: string;
  titleKa: string;
  titleEn?: string | null;
  titleRu?: string | null;
  introKa?: string;
  introEn?: string | null;
  introRu?: string | null;
  eyebrowKa?: string | null;
  eyebrowEn?: string | null;
  eyebrowRu?: string | null;
  headlineKa?: string | null;
  headlineEn?: string | null;
  headlineRu?: string | null;
  isPublished: boolean;
  blocks: BlockInput[];
  /** Omit to leave the page's menu entries unchanged. */
  menu?: PageMenu;
  /** Page colors; omit to leave unchanged. */
  style?: PageStyle;
  /** Search-engine overrides; omit to leave unchanged. */
  seo?: SeoFields;
  /** Set when the editor holds a loaded history entry (its id); only labels the new history entry. */
  restoredFrom?: string;
};

// ─── Page history (API_CONTRACTS §8.9) ──────────────────────────────────────

/** Where a saved entry was restored from, if it was. */
export type RestoredFrom = null | { kind: "version"; at: string } | { kind: "original" } | { kind: "earlier" };

/** One entry of `GET /api/admin/pages/:id/versions`, newest first. */
export type VersionListItem = {
  id: string;
  seq: number;
  /** "start": the page before history began, or changed outside the editors; "save": an admin save. */
  kind: "start" | "save";
  createdAt: string;
  authorName: string | null;
  restoredFrom: RestoredFrom;
};

/** `hasOriginal`: a built-in page, which offers its original launch version (Reset to original). */
export type VersionList = { items: VersionListItem[]; hasOriginal: boolean };

/** What loading a version left out or changed (positions are 0-based in the version). */
export type RestoreNotice = {
  missingMedia: { id: string; filename: string }[];
  omitted: { position: number; type: string; reason: "missing_media" | "invalid" }[];
  trimmed: { position: number; type: string }[];
};

/** `GET /api/admin/pages/:id/versions/:versionId` (a version) or `GET /api/admin/pages/:id/original` (a built-in page's original launch version), ready for the editors. */
export type LoadedVersion = {
  source: { kind: "version"; id: string; at: string } | { kind: "original" };
  content: {
    titleKa: string;
    titleEn: string | null;
    titleRu: string | null;
    introKa: string;
    introEn: string | null;
    introRu: string | null;
    eyebrowKa: string | null;
    eyebrowEn: string | null;
    eyebrowRu: string | null;
    headlineKa: string | null;
    headlineEn: string | null;
    headlineRu: string | null;
    style: PageStyle;
    seo: SeoFields;
    /** Preview of seo.ogImageId. */
    ogImage: ApiImage | null;
    blocks: AdminBlock[];
  };
  notice: RestoreNotice;
};

export type PublicBlock = PublicBlockBase & { style?: SectionStyle };

type PublicBlockBase =
  | { id: string; type: "heading"; level: 2 | 3; text: string }
  | { id: string; type: "text"; doc: RichTextDoc }
  | { id: string; type: "image"; image: ApiImage; caption: string }
  | { id: string; type: "banner"; image: ApiImage; title: string; text: string; button: { label: string; href: string } | null }
  | { id: string; type: "gallery"; images: ApiImage[] }
  | { id: string; type: "textImage"; image: ApiImage; imageSide: "left" | "right"; title: string; doc: RichTextDoc }
  | { id: string; type: "cards"; title: string; items: { title: string; text: string; image: ApiImage | null }[] }
  | ({ id: string } & PublicButton)
  | ({ id: string } & PublicList)
  | { id: string; type: "quote"; text: string; source: string }
  | { id: string; type: "divider"; variant: DividerVariant; size: Size3 }
  | { id: string; type: "video"; src: string; caption: string }
  | { id: string; type: "embed"; src: string; title: string; height: Size3 }
  | { id: string; type: "columns"; columns: { items: PublicElement[] }[] }
  | {
      id: string;
      type: "feature";
      imageSide: "left" | "right";
      image: ApiImage | null;
      imageKey: string | null;
      imageAlt: string;
      eyebrow: string;
      title: string;
      doc: RichTextDoc;
      quote: string;
      quoteSource: string;
      look: FeatureLook;
      points: { title: string; body: string }[];
      stats: { value: string; label: string }[];
      link: { label: string; href: string } | null;
    }
  | { id: string; type: "points"; eyebrow: string; title: string; lead: string; note: string; layout: PointsLayout; look: PointsLook; items: { title: string; body: string; extra: string }[] }
  | { id: string; type: "stats"; label: string; items: { value: string; label: string; note: string }[] }
  | { id: string; type: "steps"; eyebrow: string; title: string; marker: StepsMarker; items: { label: string; title: string; body: string }[] }
  | { id: string; type: "faq"; title: string; items: { q: string; a: string }[] }
  | { id: string; type: "team"; eyebrow: string; title: string }
  | { id: string; type: "servicesList" }
  | {
      id: string;
      type: "hero";
      /** The big gold line; missing (an older API) = BUILT TO LAST, empty = no line. */
      tagline?: string;
      title: string;
      lead: string;
      primary: { label: string; href: string } | null;
      secondary: { label: string; href: string } | null;
      facts: { label: string; value: string }[];
      /** The photos behind the opening: uploaded or built-in (by key); empty (or missing, from an older API) = the built-in three. */
      photos?: (ApiImage | { imageKey: string })[];
    }
  | { id: string; type: "slider" }
  | { id: string; type: "servicesOverview"; eyebrow: string; title: string; lead: string; linkLabel: string; image: ApiImage | null; imageKey: string | null; imageAlt: string }
  | { id: string; type: "featuredProjects"; eyebrow: string; title: string }
  | { id: string; type: "testimonials"; eyebrow: string }
  | { id: string; type: "reviews"; title: string }
  | { id: string; type: "projectsExplorer" }
  | { id: string; type: "contact"; detailsLabel: string; formTitle: string; /** null, or missing from an older API = one card per detail in Settings. */ cards?: PublicContactCard[] | null; showMap?: boolean; showRequest?: boolean };

type PublicButton = { type: "button"; items: { label: string; href: string; look: ButtonLook; newTab: boolean }[] };
type PublicList = { type: "list"; ordered: boolean; items: string[] };

/** One element inside a columns section, as the website gets it. */
export type PublicElement = { /** Its place in the saved column (older APIs send none). */ at?: number } & (
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "text"; doc: RichTextDoc }
  | { type: "image"; image: ApiImage; caption: string }
  | PublicButton
  | PublicList
);

export type PublicPage = {
  id: string;
  slug: string;
  title: string;
  intro: string;
  /** The small line above the heading ("" when none). */
  eyebrow: string;
  /** The visible heading: the page title unless the admin wrote another. */
  headline: string;
  blocks: PublicBlock[];
  updatedAt: string;
  style?: PageStyle;
};

// ─── Admin: session, overview ───────────────────────────────────────────────

export type AccessLevel = "none" | "view" | "edit";
export type AccessArea =
  | "projects"
  | "pages"
  | "slider"
  | "navigation"
  | "services"
  | "inquiries"
  | "testimonials"
  | "reviews"
  | "team"
  | "media"
  | "redirects"
  | "settings";
export type Permissions = Record<AccessArea, AccessLevel>;
export type SessionRole = { id: string; name: string; isOwner: boolean; permissions: Permissions; /** Works only on the website, with the Edit page button (no admin panel). */ siteOnly?: boolean };
export type SessionUser = { id: string; name: string; email: string; role: SessionRole };

/** Admin › Users & roles (Owners only). */
export type AdminRole = SessionRole & { description: string; people: number; pendingInvites: number };
export type AdminPerson = { id: string; name: string; email: string; role: { id: string; name: string; isOwner: boolean }; lastLoginAt: string | null; createdAt: string; isYou: boolean };
export type AdminInvite = { id: string; email: string; role: { id: string; name: string }; invitedBy: string | null; createdAt: string; expiresAt: string; expired: boolean };
export type PeopleList = { people: AdminPerson[]; invites: AdminInvite[] };
/** A fresh invitation link. `emailSent` is false while email isn't set up: pass the link on yourself. */
export type IssuedInvite = { invite: AdminInvite; link: string; emailSent: boolean };
/** What the invitation page shows before the invitee signs up. */
export type InviteDetails = { email: string; role: string; expiresAt: string };

export type InquiryStatus = "new" | "in-progress" | "resolved";
/** An answer to a field an admin added to the contact form, as the visitor saw it. */
export type InquiryAnswer = { key: string; type: ContactFieldType; label: string; value: string | string[] };
export type InquirySummary = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  /** Answers to the admin's own form fields (absent in the dashboard's short list). */
  answers?: InquiryAnswer[];
  status: InquiryStatus;
  createdAt: string;
};

/** A form field as an admin edits it (the request form; server modules/inquiries/request-form.ts). */
export type ContactFieldType = "text" | "textarea" | "email" | "phone" | "number" | "date" | "select" | "radio" | "checkboxes" | "checkbox" | "section";
export type ContactFieldOption = { id: string; labelKa: string; labelEn: string | null; labelRu: string | null };
export type AdminFormField = {
  key: string;
  type: ContactFieldType;
  labelKa: string;
  labelEn: string | null;
  labelRu: string | null;
  placeholderKa: string;
  placeholderEn: string | null;
  placeholderRu: string | null;
  helpKa: string;
  helpEn: string | null;
  helpRu: string | null;
  required: boolean;
  visible: boolean;
  width: "full" | "half";
  options: ContactFieldOption[];
};
/** How the request form behaves. Wording left empty (null) = the website's own wording in that language. */
export type AdminRequestSettings = {
  accepting: boolean;
  closedKa: string | null;
  closedEn: string | null;
  closedRu: string | null;
  titleKa: string | null;
  titleEn: string | null;
  titleRu: string | null;
  introKa: string | null;
  introEn: string | null;
  introRu: string | null;
  submitKa: string | null;
  submitEn: string | null;
  submitRu: string | null;
  noteKa: string | null;
  noteEn: string | null;
  noteRu: string | null;
  successKa: string | null;
  successEn: string | null;
  successRu: string | null;
};
/** Admin › Inquiries › Request form (GET/PUT /api/admin/request-form). */
export type AdminRequestForm = {
  fields: AdminFormField[];
  settings: AdminRequestSettings;
  updatedAt: string | null;
  defaults: { fields: AdminFormField[]; settings: AdminRequestSettings };
};

/** The emails an address can choose (server modules/notifications/email-routing.ts). */
export type EmailEvent = "call_request" | "review_submitted" | "password_reset" | "password_changed" | "admin_invite";
/** `services`: the ids of the services whose call requests the address gets; empty = all of them. */
export type EmailRecipient = { email: string; label: string; events: EmailEvent[]; services: string[]; paused: boolean };
/** A service a call request can be about, to route by (Admin › Email notifications). */
export type RoutingService = { id: string; titleKa: string; titleEn: string | null; titleRu: string | null; visible: boolean };
/** Admin › Email notifications (GET/PUT /api/admin/email-notifications). */
export type AdminEmailRouting = {
  companyEvents: EmailEvent[];
  /** The company inbox's call requests: only about these services; empty = all of them. */
  companyServices: string[];
  recipients: EmailRecipient[];
  /** Every service, in the website's order (older APIs send none). */
  services?: RoutingService[];
  /** The company inbox from Admin › Settings. */
  companyEmail: string | null;
  defaults: { companyEvents: EmailEvent[]; recipients: EmailRecipient[] };
  maxRecipients: number;
  /** Only Owners choose who hears about passwords and invitations. */
  canEditSecurity: boolean;
};
export type InquiryNote = { id: string; text: string; createdAt: string };
export type InquiryDetail = InquirySummary & { notes: InquiryNote[] };
export type InquiryCounts = { all: number; new: number; "in-progress": number; resolved: number };
export type InquiryList = { items: InquirySummary[]; page: number; pageSize: number; total: number; counts: InquiryCounts };

export type AdminNotification = { id: string; title: string; body: string; href: string; at: string; read: boolean };
export type NotificationList = { unread: number; items: AdminNotification[] };

export type ActivityEntry = { id: string; kind: string; message: string; at: string };

/** Sections the signed-in role may not see come back as null. */
export type DashboardData = {
  projects: { total: number; byStatus: Record<ProjectStatus, number> } | null;
  inquiries: { total: number; byStatus: Record<InquiryStatus, number>; perMonth: { month: string; count: number }[] } | null;
  recentInquiries: InquirySummary[] | null;
  recentProjects: { id: string; title: string; location: string; progress: number; status: ProjectStatus; updatedAt: string }[] | null;
  activity: ActivityEntry[];
};

export type SearchResult = { type: "project" | "inquiry" | "service" | "team"; id: string; label: string; meta: string; href: string };

// ─── Admin: site content ────────────────────────────────────────────────────

export type ServiceInput = {
  slug?: string | null;
  titleKa: string;
  titleEn?: string | null;
  titleRu?: string | null;
  summaryKa: string;
  summaryEn?: string | null;
  summaryRu?: string | null;
  descriptionKa: string;
  descriptionEn?: string | null;
  descriptionRu?: string | null;
  featuresKa: string[];
  featuresEn: string[];
  featuresRu: string[];
  imageId?: string | null;
  visible: boolean;
};
export type AdminService = Required<ServiceInput> & { id: string; slug: string; image: ApiImage | null; position: number; updatedAt: string };

export type TeamMemberInput = {
  nameKa: string;
  nameEn?: string | null;
  nameRu?: string | null;
  roleKa: string;
  roleEn?: string | null;
  roleRu?: string | null;
  bioKa: string;
  bioEn?: string | null;
  bioRu?: string | null;
  photoId: string;
  visible: boolean;
};
export type AdminTeamMember = Required<TeamMemberInput> & { id: string; photo: ApiImage; position: number; updatedAt: string };

export type TestimonialInput = {
  quoteKa: string;
  quoteEn?: string | null;
  quoteRu?: string | null;
  authorKa: string;
  authorEn?: string | null;
  authorRu?: string | null;
  roleKa: string;
  roleEn?: string | null;
  roleRu?: string | null;
  projectId: string | null;
  published: boolean;
};
export type AdminTestimonial = Required<TestimonialInput> & {
  id: string;
  project: { id: string; slug: string; title: string } | null;
  createdAt: string;
  updatedAt: string;
};
export type TestimonialList = { items: AdminTestimonial[]; counts: { all: number; published: number; draft: number } };

export type ReviewStatus = "pending" | "approved" | "rejected";
export type AdminReview = {
  id: string;
  fullName: string;
  text: string;
  rating: number;
  locale: "ka" | "en" | "ru";
  status: ReviewStatus;
  /** Picked for the home page (approved reviews only, at most REVIEWS_ON_HOME). */
  onHome: boolean;
  reviewedAt: string | null;
  createdAt: string;
};
/** `home`: how many are picked for the home page. */
export type ReviewList = { items: AdminReview[]; counts: { all: number; pending: number; approved: number; rejected: number; home: number } };
/** How many reviews the home page shows (the server's limit). */
export const REVIEWS_ON_HOME = 5;

export type SlideInput = {
  imageId: string;
  headingKa: string;
  headingEn?: string | null;
  headingRu?: string | null;
  textKa?: string | null;
  textEn?: string | null;
  textRu?: string | null;
  ctaLabelKa?: string | null;
  ctaLabelEn?: string | null;
  ctaLabelRu?: string | null;
  ctaUrl?: string | null;
  isPublished: boolean;
};
export type AdminSlide = {
  id: string;
  imageId: string;
  image: ApiImage;
  headingKa: string;
  headingEn: string | null;
  headingRu: string | null;
  textKa: string;
  textEn: string | null;
  textRu: string | null;
  ctaLabelKa: string;
  ctaLabelEn: string | null;
  ctaLabelRu: string | null;
  ctaUrl: string;
  isPublished: boolean;
  position: number;
  updatedAt: string;
};
export const MAX_SLIDES = 8;

export type MenuLocation = "header" | "footer";
export const MAX_MENU_ITEMS = 12;
export type NavItemInput = {
  location: MenuLocation;
  labelKa: string;
  labelEn?: string | null;
  labelRu?: string | null;
  pageId?: string | null;
  url?: string | null;
  newTab: boolean;
  visible: boolean;
};
export type AdminNavItem = {
  id: string;
  location: MenuLocation;
  labelKa: string;
  labelEn: string | null;
  labelRu: string | null;
  pageId: string | null;
  page: { id: string; title: string; isPublished: boolean } | null;
  url: string | null;
  href: string | null;
  newTab: boolean;
  visible: boolean;
  position: number;
};
export type AdminMenus = Record<MenuLocation, AdminNavItem[]>;

/** One of the company's places besides the main office. */
export type AdminLocation = { id: string; nameKa: string; nameEn: string | null; nameRu: string | null; addressKa: string; addressEn: string | null; addressRu: string | null; mapUrl: string; latitude: number | null; longitude: number | null };

export type SettingsInput = {
  companyName: string;
  taglineKa: string;
  taglineEn?: string | null;
  taglineRu?: string | null;
  email: string;
  phone: string;
  addressKa: string;
  addressEn?: string | null;
  addressRu?: string | null;
  hoursKa: string;
  hoursEn?: string | null;
  hoursRu?: string | null;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  behanceUrl: string;
  whatsappNumber: string;
  messengerUsername: string;
  mapUrl: string;
  latitude: number | null;
  longitude: number | null;
  /** Left out = unchanged. */
  locations?: AdminLocation[];
  defaultSeoDescriptionKa: string;
  defaultSeoDescriptionEn?: string | null;
  defaultSeoDescriptionRu?: string | null;
  defaultOgImageId: string | null;
  googleSiteVerification: string;
  gtmContainerId: string;
  /** The client's own logo files; null = the official logo. */
  logoOnLightId: string | null;
  logoOnDarkId: string | null;
  /** Percent of the standard logo size, 60–150. */
  headerLogoScale: number;
  footerLogoScale: number;
};
export type AdminSettings = Required<SettingsInput> & {
  defaultOgImage: ApiImage | null;
  logoOnLight: ApiImage | null;
  logoOnDark: ApiImage | null;
  updatedAt: string;
};

export type AdminRedirect = { id: string; fromPath: string; toPath: string; createdAt: string };
export type RedirectList = { items: AdminRedirect[]; page: number; pageSize: number; total: number };

/** Empty text becomes null (the API's "use the Georgian" for English fields). */
export const orNull = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);
