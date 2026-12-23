// The cards of the Contact page (the "contact" section). Each shows one of the company's details from
// Admin › Settings, or the admin's own text. On a card from Settings, every text or link left empty
// shows what Settings has. The API has the same lists (server/src/modules/pages/blocks.ts).
// Pure, with only type imports, so `npm test` can load it.

export const CONTACT_CARD_SOURCES = ["phone", "email", "address", "hours", "social", "custom"] as const;
export type ContactCardSource = (typeof CONTACT_CARD_SOURCES)[number];

export const CONTACT_CARD_ICONS = ["phone", "email", "address", "hours", "social", "message", "person", "building", "calendar", "globe", "info"] as const;
export type ContactCardIcon = (typeof CONTACT_CARD_ICONS)[number];

export const CONTACT_CARDS_MAX = 12;

/** A card as the website gets it, in one language. */
export type PublicContactCard = { source: ContactCardSource; icon: ContactCardIcon; title: string; text: string; href: string | null };

/** What the page shows until the cards are changed: one card per detail that Settings has, in this order. */
export const DEFAULT_CARD_SOURCES = ["phone", "email", "address", "hours", "social"] as const satisfies readonly ContactCardSource[];

export const defaultCardIcon = (source: ContactCardSource): ContactCardIcon => (source === "custom" ? "info" : source);

export const defaultContactCards = (): PublicContactCard[] =>
  DEFAULT_CARD_SOURCES.map((source) => ({ source, icon: defaultCardIcon(source), title: "", text: "", href: null }));

type CardFields = { source: string; icon: string; linkHref: string } & Record<`${"title" | "text"}${"Ka" | "En" | "Ru"}`, string>;

/** True while the editor's cards are the ones shown by default, so saving stores nothing for them. */
export function areDefaultCards(cards: readonly CardFields[]): boolean {
  return (
    cards.length === DEFAULT_CARD_SOURCES.length &&
    cards.every(
      (c, i) =>
        c.source === DEFAULT_CARD_SOURCES[i] &&
        c.icon === c.source &&
        [c.titleKa, c.titleEn, c.titleRu, c.textKa, c.textEn, c.textRu, c.linkHref].every((v) => !v.trim()),
    )
  );
}

/**
 * The link of a phone or email card whose text was typed on the card: that number or address itself,
 * so the card never shows one number and calls another. Null when the text is something else (then
 * the link from Settings is kept).
 */
export function linkFromText(source: ContactCardSource, text: string): string | null {
  const value = text.trim();
  if (source === "email") return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(value) ? `mailto:${value}` : null;
  if (source !== "phone" || !/^\+?[\d\s()-]+$/.test(value) || /\n/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 ? `tel:${value.startsWith("+") ? "+" : ""}${digits}` : null;
}

/** The grid of the cards, by how many there are: the website and the live editor draw the same one. */
export function contactGrid(count: number): string {
  const base = "grid gap-[1.125rem]";
  if (count < 2) return base;
  if (count === 3) return `${base} min-[701px]:grid-cols-3`;
  return `${base} min-[701px]:grid-cols-2 ${count === 4 ? "min-[1001px]:grid-cols-4" : count > 4 ? "min-[1001px]:grid-cols-3" : ""}`.trim();
}
