import * as he from "./he.js";

/**
 * Ready-made translations for languages an admin may add (Admin › Languages), shipped with the code
 * so they reach every copy of the website: a language added under one of these codes starts with
 * its interface texts filled in, and each website text that matches one of the content entries
 * (by its English source, exactly) is translated as soon as it is found. The admin can change any
 * of them afterwards; their edits are kept in the database and win.
 */
type Bundle = { ui: Record<string, string>; content: Record<string, string> };

const BUNDLES: Record<string, Bundle> = { he };

export function bundleFor(code: string): Bundle | undefined {
  return Object.hasOwn(BUNDLES, code) ? BUNDLES[code] : undefined;
}

/** The ready-made translation of one website text, if there is one. */
export function bundledText(bundle: Bundle | undefined, source: string): string | null {
  return bundle && Object.hasOwn(bundle.content, source) ? bundle.content[source]! : null;
}
