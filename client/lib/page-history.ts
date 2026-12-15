// Page history in the editors: labels for the History list, the restore notice text, and the one
// function both editors use to put a loaded version into their draft (architecture AD-11).
// Only type imports and `.ts` siblings, so `npm test` can load it; the editors pass `fromBlock` in.
import type { AdminBlock, LoadedVersion, RestoreNotice, SeoFields, VersionListItem } from "./api.ts";
import { cleanPageStyle, type PageStyle } from "./style.ts";

const TBILISI_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tbilisi",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Marks a text the admin panel translates where it shows it, with t(). */
const msg = (text: string) => text;

/** Translates an admin text (the admin panel's t()); English with its {placeholders} filled in by default. */
type Translate = (text: string, vars?: Record<string, string | number>) => string;
function fillIn(text: string, vars?: Record<string, string | number>): string {
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text;
}

/** "12 Nov, 14:05" in Tbilisi time, the one time format of page history (the month in the admin's language). */
export const historyTime = (iso: string, t: Translate = fillIn) =>
  TBILISI_TIME.formatToParts(new Date(iso))
    .map((part) => (part.type === "month" ? t(part.value === "Sept" ? "Sep" : part.value) : part.value))
    .join("");

/** What the History list calls an entry. */
export function versionLabel(item: Pick<VersionListItem, "kind" | "seq" | "restoredFrom">, t: Translate = fillIn): string {
  if (item.kind === "start") return item.seq === 1 ? t("Starting state") : t("Site update");
  const from = item.restoredFrom;
  if (!from) return t("Saved");
  if (from.kind === "version") return t("Restored from {time}", { time: historyTime(from.at, t) });
  if (from.kind === "original") return t("Restored from the original launch version");
  return t("Restored from an earlier version");
}

/** The History panel's entry for a built-in page's original (architecture AD-5, AD-7). */
export const ORIGINAL_LABEL = msg("Original launch version");

/** What the History panel loads: a saved version by its id, or a built-in page's original. */
export type HistoryTarget = { kind: "version"; id: string } | { kind: "original" };

/** The read-only route that returns a target as a `LoadedVersion`. */
export function loadPath(pageId: string, target: HistoryTarget): string {
  const page = `/api/admin/pages/${encodeURIComponent(pageId)}`;
  return target.kind === "original" ? `${page}/original` : `${page}/versions/${encodeURIComponent(target.id)}`;
}

/**
 * The toast for a load that failed. `error` is what `api()` threw (an ApiError has `status` and
 * `code`); `reload` says whether the list should be fetched again.
 */
export function loadErrorToast(
  kind: HistoryTarget["kind"],
  error: unknown,
  t: Translate = fillIn,
): { title: string; body: string; reload: boolean } {
  const e = (error && typeof error === "object" ? error : {}) as { status?: unknown; code?: unknown; message?: unknown };
  const original = kind === "original";
  if (e.status === 404) {
    return original
      ? { title: t("The original launch version isn't available"), body: t("This page, or its original, is no longer there."), reload: true }
      : { title: t("That version is gone"), body: t("It is no longer in this page's history."), reload: true };
  }
  if (e.code === "VERSION_UNREADABLE") {
    return original
      ? { title: t("The original launch version can't be loaded"), body: t("It is in a form this site can no longer read."), reload: false }
      : { title: t("This version can't be loaded"), body: t("It was saved in a form this site can no longer read."), reload: false };
  }
  return {
    title: original ? t("Could not load the original launch version") : t("Could not load the version"),
    body: typeof e.message === "string" ? e.message : "",
    reload: false,
  };
}

/** The discard prompt before loading over unsaved edits. */
export function discardPrompt(kind: HistoryTarget["kind"], t: Translate = fillIn): { description: string; confirmLabel: string } {
  return kind === "original"
    ? { description: t("Resetting puts the original launch version in the editor, replacing your unsaved edits."), confirmLabel: t("Discard and reset") }
    : { description: t("Loading this version replaces your unsaved edits in the editor."), confirmLabel: t("Discard and load") };
}

/** The line under the label: when, and who saved it. */
export function versionMeta(item: Pick<VersionListItem, "createdAt" | "authorName">, t: Translate = fillIn): string {
  const time = historyTime(item.createdAt, t);
  return item.authorName ? t("{time} by {name}", { time, name: item.authorName }) : time;
}

export const isEmptyNotice = (notice: RestoreNotice | null | undefined) =>
  !notice || (notice.missingMedia.length === 0 && notice.omitted.length === 0 && notice.trimmed.length === 0);

/**
 * The restore notice as sentences: each missing photo by file name, and each section left out or
 * changed as "section n+1" in the version. `labelOf` names a section type (the editors pass theirs).
 */
export function noticeLines(
  notice: RestoreNotice,
  labelOf: (type: string) => string = (type) => type,
  t: Translate = fillIn,
): string[] {
  const lines: string[] = [];
  if (notice.missingMedia.length) {
    const names = notice.missingMedia.map((m) => m.filename || t("a photo without a name")).join(", ");
    lines.push(notice.missingMedia.length === 1 ? t("This photo was deleted since: {names}.", { names }) : t("These photos were deleted since: {names}.", { names }));
  }
  for (const o of notice.omitted) {
    const vars = { number: o.position + 1, type: labelOf(o.type) };
    lines.push(o.reason === "missing_media" ? t("Section {number} ({type}) was left out: its photo was deleted.", vars) : t("Section {number} ({type}) was left out: the editor no longer accepts it.", vars));
  }
  for (const trimmed of notice.trimmed) lines.push(t("Section {number} ({type}) is missing some of its photos.", { number: trimmed.position + 1, type: labelOf(trimmed.type) }));
  return lines;
}

/** English, with {name} placeholders filled in: noticeLines' default (the admin passes its translator). */

/** The parts of an editor's draft a loaded version replaces. Slug, publish state and menu are never among them. */
export type HistoryFields<S> = {
  titleKa: string;
  titleEn: string;
  titleRu: string;
  introKa: string;
  introEn: string;
  introRu: string;
  eyebrowKa: string;
  eyebrowEn: string;
  eyebrowRu: string;
  headlineKa: string;
  headlineEn: string;
  headlineRu: string;
  sections: S[];
  style: PageStyle;
  seo: SeoFields;
  /** Sent with the next save; comes from the response actually applied, never from what was clicked. */
  restoredFrom: string;
};

/** A loaded version as editor fields. */
export function applyLoaded<S>(loaded: LoadedVersion, fromBlock: (block: AdminBlock) => S): HistoryFields<S> {
  const c = loaded.content;
  const s = (v: string | null | undefined) => v ?? "";
  return {
    titleKa: c.titleKa,
    titleEn: s(c.titleEn),
    titleRu: s(c.titleRu),
    introKa: c.introKa,
    introEn: s(c.introEn),
    introRu: s(c.introRu),
    eyebrowKa: s(c.eyebrowKa),
    eyebrowEn: s(c.eyebrowEn),
    eyebrowRu: s(c.eyebrowRu),
    headlineKa: s(c.headlineKa),
    headlineEn: s(c.headlineEn),
    headlineRu: s(c.headlineRu),
    sections: c.blocks.map(fromBlock),
    style: cleanPageStyle(c.style),
    seo: { ...c.seo },
    restoredFrom: loaded.source.kind === "version" ? loaded.source.id : "original",
  };
}

/**
 * The save-body fields a loaded version adds (architecture AD-11): `seo` when the draft holds one
 * from a load (the live editor; the form always sends its own), and `restoredFrom`. A plain draft adds nothing.
 */
export function loadedSaveFields(draft: { seo?: SeoFields | null; restoredFrom: string | null }): { seo?: SeoFields; restoredFrom?: string } {
  return {
    ...(draft.seo ? { seo: draft.seo } : {}),
    ...(draft.restoredFrom ? { restoredFrom: draft.restoredFrom } : {}),
  };
}

/**
 * Keeps only the newest of overlapping loads: starting one aborts the one before, and a late
 * answer to an older load is never applied.
 */
export function createLoadGate() {
  let current: AbortController | null = null;
  return {
    begin() {
      current?.abort();
      const ctrl = new AbortController();
      current = ctrl;
      return { signal: ctrl.signal, isCurrent: () => current === ctrl && !ctrl.signal.aborted };
    },
    cancel() {
      current?.abort();
      current = null;
    },
  };
}
