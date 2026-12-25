// Moving a card among its siblings in the edit page. Only `.ts` siblings, so `npm test` can load it.
import type { Section } from "@/components/admin/PageSections";

/** The list with the item at `from` moved to where the one at `to` stands; the same list when there is nothing to move. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, list[from]!);
  return next;
}

/** A section's lists that are drawn as cards. */
const CARD = /^(items|cards|points)\.([^.]+)$/;

/** The list a card of a section stands in ("items.card-7" → its section's items) and its place there; null for every other container. */
export function cardIn(section: Section | undefined, path: string): { field: string; items: { key: string }[]; index: number } | null {
  const [, field, key] = CARD.exec(path) ?? [];
  const items = section && field ? (section as unknown as Record<string, unknown>)[field] : null;
  if (!field || !Array.isArray(items)) return null;
  const index = (items as { key?: string }[]).findIndex((item) => item?.key === key);
  return index < 0 ? null : { field, items: items as { key: string }[], index };
}

/** `ids` in the wanted order; ones it doesn't know (added meanwhile) keep to the end, ones that are gone are left out. */
export function inOrder(ids: string[], wanted: string[]): string[] {
  const known = wanted.filter((id) => ids.includes(id));
  return [...known, ...ids.filter((id) => !known.includes(id))];
}
