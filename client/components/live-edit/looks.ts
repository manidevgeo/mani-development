import type { ElementStyle, ElementStylePatch } from "@/lib/style";

/** Where the looks are kept: by scope (a section's key, "page" or "site") and path ("" = the whole section or page). */
export type Looks = {
  get: (scope: string, path: string) => ElementStyle | undefined;
  set: (scope: string, path: string, patch: ElementStylePatch) => void;
  /** Whether this admin may change looks there. */
  can: (scope: string) => boolean;
  /** A container's name in the admin's language. */
  name: (scope: string, path: string, label: string) => string;
  /** The icon at a place that keeps its own (a contact card's), instead of in its look. */
  icon?: (scope: string, path: string) => string | undefined;
  /** Opens the choice of another photo; null where this admin can't change it. */
  photo: (scope: string, path: string) => (() => void) | null;
  /** The list a card stands in, and what moves it to where another card of that list stands; null for what can't be moved. */
  move?: (scope: string, path: string) => { list: string; to: (path: string) => void } | null;
  /** Deletes a text container added in the editor; null for every other container. */
  remove?: (scope: string, path: string) => (() => void) | null;
};
