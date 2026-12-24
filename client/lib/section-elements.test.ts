// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Section } from "@/components/admin/PageSections";
import { elementsByIndex, elementsByKey, sectionElements, toKeyPath } from "./section-elements.ts";

const card = (key: string, title: string) => ({ key, titleKa: title, titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", image: null });
const cards = (...items: ReturnType<typeof card>[]) => ({ key: "s-1", type: "cards", titleKa: "ბარათები", titleEn: "", titleRu: "", items, style: {} }) as unknown as Section;
const RED = { color: "#ff0000" };

describe("elements by item key", () => {
  const a = card("card-1", "A");
  const b = card("card-2", "B");
  const c = card("card-3", "C");

  it("a look stays with its card when cards are moved or removed", () => {
    const { elements } = elementsByKey(cards(a, b, c), { "items.2.title": RED, "items.0": { background: "#112233" }, title: { size: 150 } });
    assert.deepEqual(elements, { "items.card-3.title": RED, "items.card-1": { background: "#112233" }, title: { size: 150 } });
    assert.deepEqual(elementsByIndex(cards(c, a), elements).elements, { "items.0.title": RED, "items.1": { background: "#112233" }, title: { size: 150 } });
    // Its card is gone, and its look with it.
    assert.deepEqual(elementsByIndex(cards(b), elements).elements, { title: { size: 150 } });
    assert.deepEqual(elementsByIndex(cards(b), { "items.card-1": RED }), {});
  });

  it("reaches the pieces of a column, and fields the website draws under another name", () => {
    const columns = { type: "columns", columns: [{ key: "col-1", items: [{ key: "s-5", type: "button", items: [{ key: "btn-1", labelKa: "x" }] }] }] };
    assert.equal(toKeyPath(columns, "columns.0.items.0.items.0.label"), "columns.col-1.items.s-5.items.btn-1.label");
    assert.equal(toKeyPath({ type: "hero", primaryLabelKa: "x" }, "primary.label"), "primary.label");
  });

  it("lists the written texts and the cards", () => {
    assert.deepEqual(sectionElements(cards(a, b)).map((e) => [e.path, e.kind, e.excerpt]), [
      ["title", "text", "ბარათები"],
      ["items.0.title", "text", "A"],
      ["items.1.title", "text", "B"],
      ["items.0", "box", ""],
      ["items.1", "box", ""],
    ]);
  });
});
