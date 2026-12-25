// Shapes of the public API (server/docs/API_CONTRACTS.md §5–8), already in the visitor's language,
// plus small pure helpers. No server-only or client-only imports: used on both sides.
import type { MapPlace } from "./map-places";
import type { ContactChannel } from "./analytics";
import type { ApiImage, ProjectCard, ProjectDetail } from "./api";
import type { ElementStyles } from "./style";
import type { Project } from "./types";

export const COMPANY_NAME = "MANI DEVELOPMENT";

/** One visible contact form field in the visitor's language (GET /api/public/contact-form). */
export type PublicContactField = {
  key: string;
  type: "text" | "textarea" | "email" | "phone" | "number" | "date" | "select" | "radio" | "checkboxes" | "checkbox" | "section";
  label: string;
  placeholder: string;
  help: string;
  required: boolean;
  width: "full" | "half";
  options: { id: string; label: string }[];
};

/** How the contact form behaves, in one language; empty text = the website's own wording. */
export type PublicContactSettings = {
  accepting: boolean;
  closedMessage: string;
  submit: string;
  note: string;
  /** `{name}` stands for the visitor's first name. */
  successTitle: string;
  successBody: string;
};
/** The contact form as the admin set it up. */
export type PublicContactForm = { fields: PublicContactField[]; settings: PublicContactSettings | null };

/** One visible field of the request form ("Request a call"), in the visitor's language (GET /api/public/request-form). */
export type PublicRequestField = PublicContactField;
/** How the request form behaves, in one language; empty text = the website's own wording. */
export type PublicRequestSettings = {
  accepting: boolean;
  closedMessage: string;
  title: string;
  intro: string;
  submit: string;
  note: string;
  /** `{name}` stands for the visitor's first name. */
  success: string;
};
/** The request form as the admin set it up; `null` settings = the website's own. */
export type PublicRequestForm = { fields: PublicRequestField[]; settings: PublicRequestSettings | null };

export type PublicSettings = {
  companyName: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  hours: string;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  behanceUrl: string;
  /** International digits without "+", or "" (feature off). */
  whatsappNumber: string;
  messengerUsername: string;
  mapUrl: string;
  latitude: number | null;
  longitude: number | null;
  /** The company's other places, in the visitor's language. Left out by an older API (mid-deploy). */
  locations?: MapPlace[];
  defaultSeoDescription: string;
  defaultOgImage: ApiImage | null;
  googleSiteVerification: string;
  gtmContainerId: string;
  /** The client's own logo for light backgrounds, and for dark ones (footer, photos); null = official. */
  logoOnLight: ApiImage | null;
  logoOnDark: ApiImage | null;
  /** Percent of the standard logo size in the header and the footer. */
  headerLogoScale: number;
  footerLogoScale: number;
  /** The message after a visitor sends a review (Admin › Reviews); "" = the built-in text. */
  reviewThanksTitle: string;
  reviewThanksBody: string;
};

/** What the site shows when the API can't be reached: the name only, every feature off. */
export const EMPTY_SETTINGS: PublicSettings = {
  companyName: COMPANY_NAME,
  tagline: "",
  email: "",
  phone: "",
  address: "",
  hours: "",
  instagramUrl: "",
  linkedinUrl: "",
  facebookUrl: "",
  behanceUrl: "",
  whatsappNumber: "",
  messengerUsername: "",
  mapUrl: "",
  latitude: null,
  longitude: null,
  locations: [],
  defaultSeoDescription: "",
  defaultOgImage: null,
  googleSiteVerification: "",
  gtmContainerId: "",
  logoOnLight: null,
  logoOnDark: null,
  headerLogoScale: 100,
  footerLogoScale: 100,
  reviewThanksTitle: "",
  reviewThanksBody: "",
};

export type PublicService = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  features: string[];
  image: ApiImage | null;
};

export type PublicTeamMember = { id: string; name: string; role: string; bio: string; photo: ApiImage };

export type PublicTestimonial = {
  id: string;
  quote: string;
  author: string;
  role: string;
  project: { slug: string; title: string } | null;
};

/** An approved visitor review, shown as written (not translated). */
export type PublicReview = { id: string; fullName: string; text: string; rating: number; createdAt: string };

export type PublicSlide = {
  id: string;
  image: ApiImage;
  heading: string;
  text: string;
  cta: { label: string; href: string } | null;
};

/** Resolved search-engine fields of a project or page (API_CONTRACTS §8.2). */
export type PublicSeo = { title: string; description: string; image: ApiImage | null; index: boolean; follow: boolean };

export type SitemapEntry = { path: string; lastModified: string; locales: string[] };

/** `id`: the menu entry's (an older API sends none); `ui`: the fixed text its label is, for the website's own links. */
export type NavLink = { id?: string; ui?: string; label: string; href: string; newTab: boolean };
/** The admin's fixed texts in one language and the look of single texts and containers (GET /api/public/site-look). */
export type PublicSiteLook = { texts: Record<string, string>; styles: ElementStyles };
export type Menus = { header: NavLink[]; footer: NavLink[] };

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Maps an API project to the shape the existing website components use (lib/types.ts). */
export function toProject(p: ProjectCard | ProjectDetail): Project {
  const detail = "description" in p ? p : undefined;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    description: detail?.description ?? "",
    location: p.location,
    city: p.city,
    category: p.category,
    status: p.status,
    progress: p.progress,
    startDate: p.startDate,
    estimatedCompletion: p.estimatedCompletion,
    completionDate: p.completionDate ?? undefined,
    featured: p.featured,
    cover: p.cover.src,
    gallery: detail?.gallery.map((g) => g.src) ?? [],
    specs: detail?.specs ?? [],
    architect: detail?.architect ?? "",
    updatedAt: p.updatedAt,
  };
}

// ─── Contact channels ──────────────────────────────────────────────────────

export type { ContactChannel };

/** The link for a contact channel, or null when the setting is empty (the button is then hidden). */
export function contactHref(channel: ContactChannel, s: PublicSettings): string | null {
  switch (channel) {
    case "phone": {
      const digits = s.phone.replace(/[^\d+]/g, "");
      return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null;
    }
    case "email":
      return /^[^\s@]+@[^\s@]+$/.test(s.email) ? `mailto:${s.email}` : null;
    case "whatsapp":
      return /^\d{8,15}$/.test(s.whatsappNumber) ? `https://wa.me/${s.whatsappNumber}` : null;
    case "messenger":
      // A Messenger chat with the company's page (messenger.com/t/<username>), not its Facebook profile.
      return /^[A-Za-z0-9.]+$/.test(s.messengerUsername) ? `https://www.messenger.com/t/${s.messengerUsername}` : null;
    case "map":
      if (/^https:\/\//i.test(s.mapUrl)) return s.mapUrl;
      if (s.latitude !== null && s.longitude !== null) {
        return `https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`;
      }
      return null;
  }
}

export type SocialNetwork = "facebook" | "instagram" | "linkedin" | "behance";

/**
 * The company's social profiles in the order the site shows them (Facebook, Instagram, LinkedIn,
 * Behance), each with its link from Admin → Settings, or null when that link is empty.
 */
export function socialLinks(s: PublicSettings): { network: SocialNetwork; name: string; href: string | null }[] {
  const link = (url: string) => (/^https?:\/\//i.test(url) ? url : null);
  return [
    { network: "facebook", name: "Facebook", href: link(s.facebookUrl) },
    { network: "instagram", name: "Instagram", href: link(s.instagramUrl) },
    { network: "linkedin", name: "LinkedIn", href: link(s.linkedinUrl) },
    { network: "behance", name: "Behance", href: link(s.behanceUrl) },
  ];
}

/** Only on-site paths and https addresses are shown as links. */
export function isSafeLink(href: string): boolean {
  return (href.startsWith("/") && !href.startsWith("//")) || /^https:\/\//i.test(href);
}
