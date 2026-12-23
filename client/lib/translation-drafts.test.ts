import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RichTextDoc } from "./api.ts";
import { TranslationDrafts, baseText, type TextValue, type TranslationItem } from "./translation-drafts.ts";

const doc = (text: string): RichTextDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

/** Drafts over a fake server that knows `texts` in Hebrew. */
async function setup(texts: Record<string, TextValue> = {}, docs: [RichTextDoc, RichTextDoc][] = []) {
  const saved: TranslationItem[] = [];
  const asked: TextValue[] = [];
  const drafts = new TranslationDrafts({
    languages: async () => [{ code: "he", nativeName: "עברית", shortLabel: "HE", baseLocale: "en" }],
    lookup: async (sources) => {
      asked.push(...sources);
      return sources.map((s) => ({
        fixed: s === "42",
        texts: { he: typeof s === "string" ? (texts[s] ?? null) : (docs.find(([d]) => JSON.stringify(d) === JSON.stringify(s))?.[1] ?? null) },
      }));
    },
    save: async (items) => void saved.push(...items),
  });
  await drafts.start();
  return { drafts, saved, asked, body: (o: unknown) => o };
}

describe("the text a language starts from", () => {
  it("is its base language, else English, else Georgian", () => {
    assert.equal(baseText("en", { ka: "კი", en: "Yes", ru: "Да" }), "Yes");
    assert.equal(baseText("en", { ka: "კი", en: " ", ru: "Да" }), "კი");
    assert.equal(baseText("ru", { ka: "კი", en: "Yes", ru: "" }), "Yes");
    assert.equal(baseText("en", { ka: "", en: "", ru: "Да" }), null);
  });
  it("has no fallback for exact texts", () => {
    assert.equal(baseText("en", { ka: "კი", en: "", ru: "Да" }, true), null);
  });
});

describe("translation drafts", () => {
  it("shows the saved translation, then what is written, and saves only the texts in the form", async () => {
    const { drafts, saved } = await setup({ Home: "בית" });
    await drafts.loadAll({ a: "Home", b: "About" });
    assert.equal(drafts.get("he", "Home"), "בית");
    assert.equal(drafts.dirty, false);
    drafts.set("he", "About", "אודות");
    drafts.set("he", "Gone", "נעלם");
    assert.equal(drafts.dirty, true);
    await drafts.save({ titleEn: " About ", list: [{ x: "Home" }] });
    assert.deepEqual(saved, [{ code: "he", source: "About", text: "אודות" }]);
    assert.equal(drafts.dirty, false);
    assert.equal(drafts.get("he", "About"), "אודות");
  });

  it("isn't dirty once the text is written back as it was", async () => {
    const { drafts } = await setup({ Home: "בית" });
    await drafts.loadAll("Home");
    drafts.set("he", "Home", "x");
    drafts.set("he", "Home", "בית");
    assert.equal(drafts.dirty, false);
  });

  it("clears a translation", async () => {
    const { drafts, saved } = await setup({ Home: "בית" });
    await drafts.loadAll("Home");
    drafts.set("he", "Home", " ");
    await drafts.save("Home");
    assert.deepEqual(saved, [{ code: "he", source: "Home", text: null }]);
  });

  it("carries the translation along while the English is reworded, letter by letter", async () => {
    const { drafts, saved } = await setup({ Homes: "בתים", Home: "בית" });
    await drafts.loadAll(["Homes", "Home"]);
    drafts.rename("he", "Homes", "Home");
    // Passing over a text with a translation of its own shows that one…
    assert.equal(drafts.get("he", "Home"), "בית");
    drafts.rename("he", "Home", "Home s");
    // …and loses nothing.
    assert.equal(drafts.get("he", "Home s"), "בתים");
    await drafts.save({ titleEn: "Home s" });
    assert.deepEqual(saved, [{ code: "he", source: "Home s", text: "בתים" }]);
  });

  it("never lets a carried translation replace the new text's own, even one not loaded yet", async () => {
    const { drafts, saved, asked } = await setup({ Old: "ישן", New: "חדש" });
    await drafts.loadAll("Old");
    drafts.rename("he", "Old", "New");
    await drafts.save("New");
    assert.ok(asked.includes("New"));
    assert.deepEqual(saved, []);
    assert.equal(drafts.get("he", "New"), "חדש");
  });

  it("keeps each line of a list beside its item when lines are added, moved and reworded", async () => {
    const { drafts, saved } = await setup({ Walls: "קירות", Roof: "גג" });
    await drafts.loadAll(["Walls", "Roof"]);
    assert.equal(drafts.getLines("he", "Walls\nRoof"), "קירות\nגג");
    drafts.renameLines("he", "Walls\nRoof", "Floor\nWalls\nRoof");
    assert.equal(drafts.getLines("he", "Floor\nWalls\nRoof"), "\nקירות\nגג");
    drafts.setLines("he", "Floor\nWalls\nRoof", "רצפה\nקירות\nגג");
    drafts.renameLines("he", "Floor\nWalls\nRoof", "Floor\nWalls\nRoofs");
    await drafts.save({ featuresEn: ["Floor", "Walls", "Roofs"] });
    assert.deepEqual(saved, [
      { code: "he", source: "Floor", text: "רצפה" },
      { code: "he", source: "Roofs", text: "גג" },
    ]);
  });

  it("lets a new line be typed in a list's translation", async () => {
    const { drafts } = await setup();
    drafts.setLines("he", "A1\nB1", "א\n");
    assert.equal(drafts.getLines("he", "A1\nB1"), "א\n");
  });

  it("goes back to what was written before a cancelled dialog", async () => {
    const { drafts } = await setup();
    drafts.set("he", "Name", "שם");
    const restore = drafts.snapshot();
    drafts.set("he", "Name", "x");
    drafts.set("he", "Phone", "y");
    restore();
    assert.equal(drafts.get("he", "Name"), "שם");
    assert.equal(drafts.get("he", "Phone"), null);
  });

  it("handles formatted texts as a whole", async () => {
    const { drafts, saved } = await setup({}, [[doc("Hello"), doc("שלום")]]);
    await drafts.loadAll({ docEn: doc("Hello") });
    assert.deepEqual(drafts.get("he", doc("Hello")), doc("שלום"));
    drafts.rename("he", doc("Hello"), doc("Hello!"));
    await drafts.save({ blocks: [{ docEn: doc("Hello!") }] });
    assert.deepEqual(saved, [{ code: "he", source: doc("Hello!"), text: doc("שלום") }]);
  });

  it("asks for a text once, and not at all for one typed past", async () => {
    const { drafts, asked } = await setup();
    drafts.request("One");
    drafts.request("One");
    drafts.request("On")();
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(asked, ["One"]);
    assert.equal(drafts.isLoaded("One"), true);
    assert.equal(drafts.isFixed("One"), false);
  });

  it("works without the server's languages", async () => {
    const drafts = new TranslationDrafts({ languages: () => Promise.reject(new Error("old API")), lookup: async () => [], save: async () => {} });
    await drafts.start();
    assert.deepEqual(drafts.languages, []);
    await drafts.save("x");
  });
});
