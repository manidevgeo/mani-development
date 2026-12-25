// What the website's own texts and containers are called in the editor (SiteEdit.tsx keys).
import { msg, type Translate } from "@/i18n/admin";

const FIELD: Record<string, string> = {
  title: msg("Title"),
  summary: msg("Short text"),
  description: msg("Description"),
  features: msg("List point"),
  name: msg("Name"),
  role: msg("Role"),
  bio: msg("Short text"),
  heading: msg("Slide heading"),
  text: msg("Slide text"),
  ctaLabel: msg("Button label"),
  quote: msg("Quote"),
  author: msg("Who said it"),
  label: msg("Menu label"),
  phone: msg("Phone"),
  email: msg("Email"),
  address: msg("Address"),
  card: msg("Card"),
  page: msg("Page"),
  button: msg("Button"),
};

const BOX: Record<string, string> = {
  header: msg("Header"),
  footer: msg("Footer"),
  "floating-phone": msg("Button"),
  "floating-whatsapp": msg("Button"),
  "floating-messenger": msg("Button"),
  "floating-phone-label": msg("Label"),
  "floating-whatsapp-label": msg("Label"),
  "floating-messenger-label": msg("Label"),
  "social-button": msg("Button"),
  contacts: msg("Contacts panel"),
  reviews: msg("Reviews panel"),
  review: msg("Review"),
  "review-card": msg("Review card"),
  "review-button": msg("Button"),
  testimonials: msg("Testimonials panel"),
  map: msg("Map panel"),
  "map-card": msg("Map panel"),
  "service-panel": msg("Panel"),
  "service-request": msg("Request panel"),
  "services-head": msg("Panel"),
  "request-button": msg("Button"),
  "about-cta": msg("Request panel"),
};

/** A key's name in the admin's language: "service.<id>.title" → "Title". */
export function siteLabel(key: string, t: Translate): string {
  const [kind, name, field] = key.split(".");
  if (kind === "ui") return t("Website text");
  const label = kind === "location" ? { name: msg("Location name"), address: msg("Location address") }[field ?? ""] : kind === "box" ? BOX[name ?? ""] : FIELD[(kind === "settings" ? name : field) ?? ""];
  return label ? t(label) : t("Text");
}
