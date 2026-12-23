import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reworded, standIn, takeApart } from "./added-language.ts";

const doc = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }] });
const page = {
  slug: "about",
  titleKa: "ჩვენ",
  titleEn: "About",
  titleRu: "О нас",
  sections: [
    {
      key: "a",
      imageSide: "left",
      docKa: doc("ქა"),
      docEn: null,
      docRu: null,
      items: [
        { key: "1", titleKa: "ერთი", titleEn: "One", titleRu: "" },
        { key: "2", titleKa: "", titleEn: "", titleRu: "" },
      ],
    },
  ],
};
const HE: Record<string, string> = { About: "אודות", One: "אחת" };
const shown = standIn(page, "en", (s) => (typeof s === "string" ? (HE[s] ?? null) : null));

describe("a page drawn in an added language", () => {
  it("shows the translation, over the text it translates", () => {
    assert.deepEqual([shown.titleKa, shown.titleEn, shown.titleRu, shown.slug], ["About", "אודות", "", "about"]);
    const [s] = shown.sections;
    assert.deepEqual([s!.docKa, s!.docEn], [doc("ქა"), null]);
    assert.deepEqual(s!.items[1], { key: "2", titleKa: "", titleEn: "", titleRu: "" });
  });

  it("sends changed texts to the translations and leaves the page's own alone", () => {
    const written: unknown[] = [];
    const next = structuredClone(shown);
    next.titleEn = "עלינו";
    next.sections[0]!.items[0]!.titleEn = "1";
    next.sections[0]!.items[1]!.titleEn = "2";
    const real = takeApart(next, shown, page, (source, value) => written.push([source, value]));
    assert.deepEqual(real, page);
    assert.deepEqual(written.sort(), [["About", "עלינו"], ["One", "1"], [null, "2"]].sort());
  });

  it("keeps items' own texts when items are added, removed or moved", () => {
    const next = structuredClone(shown);
    const [one] = next.sections[0]!.items;
    next.sections[0]!.items = [{ key: "3", titleKa: "", titleEn: "", titleRu: "" }, one!];
    next.sections[0]!.imageSide = "right";
    const written: unknown[] = [];
    // Copies of formatted texts count as unchanged only when they are the same object.
    next.sections[0]!.docKa = shown.sections[0]!.docKa;
    const real = takeApart(next, shown, page, (...w) => written.push(w));
    assert.deepEqual(real.sections[0]!.items, [{ key: "3", titleKa: "", titleEn: "", titleRu: "" }, page.sections[0]!.items[0]]);
    assert.equal(real.sections[0]!.imageSide, "right");
    assert.deepEqual(written, []);
  });

  it("finds the texts reworded in a built-in language", () => {
    const after = structuredClone(page);
    after.titleEn = "About us";
    after.titleRu = "Мы";
    after.sections[0]!.items[0]!.titleKa = "I";
    after.sections[0]!.items.reverse();
    const found: unknown[] = [];
    reworded({ ...page, sections: page.sections }, { ...after, sections: [{ ...after.sections[0]!, docKa: page.sections[0]!.docKa }] }, "en", (from, to) => found.push([from, to]));
    assert.deepEqual(found, [["About", "About us"]]);
  });
});
