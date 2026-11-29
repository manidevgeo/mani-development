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

/** "12 Nov, 14:05" in Tbilisi time, the one time format of page history. */
export const historyTime = (iso: string) => TBILISI_TIME.format(new Date(iso));

/** What the History list calls an entry. */
export function versionLabel(item: Pick<VersionListItem, "kind" | "seq" | "restoredFrom">): string {
  if (item.kind === "start") return item.seq === 1 ? "Starting state" : "Site update";
  const from = item.restoredFrom;
  if (!from) return "Saved";
  if (from.kind === "version") return `Restored from ${historyTime(from.at)}`;
  if (from.kind === "original") return "Restored from the original launch version";
  return "Restored from an earlier version";
}

/** The History panel's entry for a built-in page's original (architecture AD-5, AD-7). */
export const ORIGINAL_LABEL = "Original launch version";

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
): { title: string; body: string; reload: boolean } {
  const e = (error && typeof error === "object" ? error : {}) as { status?: unknown; code?: unknown; message?: unknown };
  const original = kind === "original";
  if (e.status === 404) {
    return original
      ? { title: "The original launch version isn't available", body: "This page, or its original, is no longer there.", reload: true }
      : { title: "That version is gone", body: "It is no longer in this page's history.", reload: true };
  }
  if (e.code === "VERSION_UNREADABLE") {
    return original
      ? { title: "The original launch version can't be loaded", body: "It is in a form this site can no longer read.", reload: false }
      : { title: "This version can't be loaded", body: "It was saved in a form this site can no longer read.", reload: false };
  }
  return {
    title: original ? "Could not load the original launch version" : "Could not load the version",
    body: typeof e.message === "string" ? e.message : "",
    reload: false,
  };
}

/** The discard prompt before loading over unsaved edits. */
export function discardPrompt(kind: HistoryTarget["kind"]): { description: string; confirmLabel: string } {
  return kind === "original"
    ? { description: "Resetting puts the original launch version in the editor, replacing your unsaved edits.", confirmLabel: "Discard and reset" }
    : { description: "Loading this version replaces your unsaved edits in the editor.", confirmLabel: "Discard and load" };
}

/** The line under the label: when, and who saved it. */
export function versionMeta(item: Pick<VersionListItem, "createdAt" | "authorName">): string {
  const time = historyTime(item.createdAt);
  return item.authorName ? `${time} by ${item.authorName}` : time;
}

export const isEmptyNotice = (notice: RestoreNotice | null | undefined) =>
  !notice || (notice.missingMedia.length === 0 && notice.omitted.length === 0 && notice.trimmed.length === 0);

/**
 * The restore notice as sentences: each missing photo by file name, and each section left out or
 * changed as "section n+1" in the version. `labelOf` names a section type (the editors pass theirs).
 */
export function noticeLines(notice: RestoreNotice, labelOf: (type: string) => string = (type) => type): string[] {
  const lines: string[] = [];
  if (notice.missingMedia.length) {
    const names = notice.missingMedia.map((m) => m.filename || "a photo without a name");
    lines.push(`${names.length === 1 ? "This photo was" : "These photos were"} deleted since: ${names.join(", ")}.`);
  }
  for (const o of notice.omitted) {
    const why = o.reason === "missing_media" ? "its photo was deleted" : "the editor no longer accepts it";
    lines.push(`Section ${o.position + 1} (${labelOf(o.type)}) was left out: ${why}.`);
  }
  for (const t of notice.trimmed) lines.push(`Section ${t.position + 1} (${labelOf(t.type)}) is missing some of its photos.`);
  return lines;
}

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
