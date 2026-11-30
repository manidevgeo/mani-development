// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AdminBlock, LoadedVersion } from "./api.ts";
import {
  applyLoaded,
  createLoadGate,
  discardPrompt,
  historyTime,
  isEmptyNotice,
  loadedSaveFields,
  loadErrorToast,
  loadPath,
  noticeLines,
  ORIGINAL_LABEL,
  versionLabel,
  versionMeta,
} from "./page-history.ts";

const seo = { titleKa: "SEO", titleEn: null, titleRu: null, descriptionKa: "", descriptionEn: null, descriptionRu: null, ogImageId: null, robotsIndex: false, robotsFollow: true };

function loaded(sourceId = "v-1"): LoadedVersion {
  return {
    source: { kind: "version", id: sourceId, at: "2026-11-12T22:30:00.000Z" },
    content: {
      titleKa: "გარანტია",
      titleEn: "Warranty",
      titleRu: null,
      introKa: "",
      introEn: null,
      introRu: null,
      eyebrowKa: null,
      eyebrowEn: null,
      eyebrowRu: null,
      headlineKa: "სათაური",
      headlineEn: null,
      headlineRu: null,
      style: { background: "#111111", textColor: null, accent: null },
      seo,
      ogImage: null,
      blocks: [{ id: "b1", type: "heading", level: 2, textKa: "ერთი" } as AdminBlock, { id: "b2", type: "divider", variant: "line", size: "small" } as AdminBlock],
    },
    notice: { missingMedia: [], omitted: [], trimmed: [] },
  };
}

describe("applyLoaded", () => {
  it("U-11: gives only texts, sections, colors, SEO and the restore source, the source taken from the response", () => {
    const seen: string[] = [];
    const fields = applyLoaded(loaded("v-from-response"), (b) => {
      seen.push(b.id);
      return { key: b.id, type: b.type };
    });

    assert.deepEqual(Object.keys(fields).sort(), [
      "eyebrowEn", "eyebrowKa", "eyebrowRu", "headlineEn", "headlineKa", "headlineRu", "introEn", "introKa", "introRu",
      "restoredFrom", "sections", "seo", "style", "titleEn", "titleKa", "titleRu",
    ]);
    for (const left of ["slug", "isPublished", "menu"]) assert.equal(left in fields, false);
    assert.equal(fields.titleEn, "Warranty");
    assert.equal(fields.titleRu, "");
    assert.equal(fields.headlineKa, "სათაური");
    assert.deepEqual(fields.sections, [{ key: "b1", type: "heading" }, { key: "b2", type: "divider" }]);
    assert.deepEqual(seen, ["b1", "b2"]);
    assert.deepEqual(fields.style, { background: "#111111", textColor: null, accent: null });
    assert.deepEqual(fields.seo, seo);
    assert.equal(fields.restoredFrom, "v-from-response");
  });
});

describe("loadedSaveFields", () => {
  it("sends the loaded SEO and restore source after a load", () => {
    const fields = applyLoaded(loaded("v-7"), (b) => b.id);
    assert.deepEqual(loadedSaveFields({ seo: fields.seo, restoredFrom: fields.restoredFrom }), { seo, restoredFrom: "v-7" });
    // The admin form sends its own SEO; it passes only the restore source.
    assert.deepEqual(loadedSaveFields({ restoredFrom: "v-7" }), { restoredFrom: "v-7" });
  });

  it("adds nothing for a draft that never loaded a version, so stored SEO stays as it is", () => {
    assert.deepEqual(loadedSaveFields({ seo: null, restoredFrom: null }), {});
    assert.deepEqual(loadedSaveFields({ restoredFrom: null }), {});
  });
});

describe("History labels", () => {
  it("U-12: names each kind of entry, with times in Tbilisi", () => {
    const at = "2026-11-12T22:30:00.000Z";
    assert.equal(historyTime(at), "13 Nov, 02:30");
    assert.equal(versionLabel({ kind: "start", seq: 1, restoredFrom: null }), "Starting state");
    assert.equal(versionLabel({ kind: "start", seq: 7, restoredFrom: null }), "Site update");
    assert.equal(versionLabel({ kind: "save", seq: 3, restoredFrom: null }), "Saved");
    assert.equal(versionLabel({ kind: "save", seq: 4, restoredFrom: { kind: "version", at } }), "Restored from 13 Nov, 02:30");
    assert.equal(versionLabel({ kind: "save", seq: 5, restoredFrom: { kind: "original" } }), "Restored from the original launch version");
    assert.equal(versionLabel({ kind: "save", seq: 6, restoredFrom: { kind: "earlier" } }), "Restored from an earlier version");
    assert.equal(versionMeta({ createdAt: at, authorName: "Nino" }), "13 Nov, 02:30 by Nino");
    assert.equal(versionMeta({ createdAt: at, authorName: null }), "13 Nov, 02:30");
  });
});

describe("restore notice", () => {
  it("U-13: names every missing photo and every left-out or changed section as 'section n+1'", () => {
    const notice = {
      missingMedia: [
        { id: "m1", filename: "roof.jpg" },
        { id: "m2", filename: "door.png" },
      ],
      omitted: [{ position: 0, type: "image", reason: "missing_media" as const }],
      trimmed: [{ position: 3, type: "gallery" }],
    };

    const lines = noticeLines(notice, (type) => (type === "image" ? "Photo" : "Gallery"));

    assert.deepEqual(lines, [
      "These photos were deleted since: roof.jpg, door.png.",
      "Section 1 (Photo) was left out: its photo was deleted.",
      "Section 4 (Gallery) is missing some of its photos.",
    ]);
    assert.equal(isEmptyNotice(notice), false);
    assert.equal(isEmptyNotice({ missingMedia: [], omitted: [], trimmed: [] }), true);
    assert.deepEqual(noticeLines({ missingMedia: [], omitted: [{ position: 2, type: "retired", reason: "invalid" }], trimmed: [] }), [
      "Section 3 (retired) was left out: the editor no longer accepts it.",
    ]);
  });
});

describe("createLoadGate", () => {
  it("U-14: drops an older load that answers after a newer one", async () => {
    const gate = createLoadGate();
    const applied: string[] = [];
    const later = (value: string, ms: number) => new Promise<string>((resolve) => setTimeout(() => resolve(value), ms));

    const run = async (value: string, ms: number) => {
      const { signal, isCurrent } = gate.begin();
      const result = await later(value, ms);
      if (isCurrent()) applied.push(result);
      return signal.aborted;
    };
    const [olderAborted, newerAborted] = await Promise.all([run("older", 30), run("newer", 5)]);

    assert.deepEqual(applied, ["newer"]);
    assert.equal(olderAborted, true);
    assert.equal(newerAborted, false);
  });
});

describe("the original launch version", () => {
  it("loads from the original route; a version from its own", () => {
    assert.equal(loadPath("p-1", { kind: "original" }), "/api/admin/pages/p-1/original");
    assert.equal(loadPath("p-1", { kind: "version", id: "v-2" }), "/api/admin/pages/p-1/versions/v-2");
    assert.equal(ORIGINAL_LABEL, "Original launch version");
  });

  it("load errors name what was loaded: 404, unreadable and anything else, for a version and the original", () => {
    const notFound = { status: 404, code: "NOT_FOUND", message: "x" };
    const unreadable = { status: 422, code: "VERSION_UNREADABLE", message: "x" };
    const other = new Error("Network down");

    assert.deepEqual(loadErrorToast("version", notFound), { title: "That version is gone", body: "It is no longer in this page's history.", reload: true });
    assert.deepEqual(loadErrorToast("original", notFound), { title: "The original launch version isn't available", body: "This page, or its original, is no longer there.", reload: true });
    assert.deepEqual(loadErrorToast("version", unreadable), { title: "This version can't be loaded", body: "It was saved in a form this site can no longer read.", reload: false });
    assert.deepEqual(loadErrorToast("original", unreadable), { title: "The original launch version can't be loaded", body: "It is in a form this site can no longer read.", reload: false });
    assert.deepEqual(loadErrorToast("version", other), { title: "Could not load the version", body: "Network down", reload: false });
    assert.deepEqual(loadErrorToast("original", other), { title: "Could not load the original launch version", body: "Network down", reload: false });
    assert.deepEqual(loadErrorToast("original", "odd"), { title: "Could not load the original launch version", body: "", reload: false });
  });

  it("the discard prompt says reset for the original and load for a version", () => {
    assert.deepEqual(discardPrompt("original"), { description: "Resetting puts the original launch version in the editor, replacing your unsaved edits.", confirmLabel: "Discard and reset" });
    assert.deepEqual(discardPrompt("version"), { description: "Loading this version replaces your unsaved edits in the editor.", confirmLabel: "Discard and load" });
  });

  it("a loaded original saves as a restore from the original, labelled so in the list", () => {
    const original: LoadedVersion = { ...loaded(), source: { kind: "original" } };
    const fields = applyLoaded(original, (b) => b.id);

    assert.equal(fields.restoredFrom, "original");
    assert.deepEqual(loadedSaveFields({ seo: fields.seo, restoredFrom: fields.restoredFrom }), { seo, restoredFrom: "original" });
    assert.equal(versionLabel({ kind: "save", seq: 4, restoredFrom: { kind: "original" } }), "Restored from the original launch version");
  });
});
