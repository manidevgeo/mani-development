// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fieldKey, getField, setField } from "./text-editing.ts";

const point = (key: string, title: string) => ({ key, titleKa: `${title} ka`, titleEn: `${title} en`, titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "" });

describe("fieldKey", () => {
  it("adds the language to the last part of the path", () => {
    assert.deepEqual(fieldKey("title", "ka"), ["titleKa"]);
    assert.deepEqual(fieldKey("items.2.body", "ru"), ["items", "2", "bodyRu"]);
    assert.deepEqual(fieldKey("facts.0.value", "en"), ["facts", "0", "valueEn"]);
  });

  it("maps the hero buttons' labels to their editor fields", () => {
    assert.deepEqual(fieldKey("primary.label", "ka"), ["primaryLabelKa"]);
    assert.deepEqual(fieldKey("secondary.label", "ru"), ["secondaryLabelRu"]);
  });

  it("maps a link's label to the editor's link label", () => {
    assert.deepEqual(fieldKey("link.label", "en"), ["linkLabelEn"]);
    assert.deepEqual(fieldKey("linkLabel", "ka"), ["linkLabelKa"]);
  });
});

describe("getField", () => {
  it("reads a hero fact's value in English", () => {
    const hero = { type: "hero", facts: [{ key: "f", labelKa: "წელი", labelEn: "Year", labelRu: "", valueKa: "2010 ka", valueEn: "2010", valueRu: "" }] };
    assert.equal(getField(hero, "facts.0.value", "en"), "2010");
  });

  it("reads a button label and gives undefined for a missing item", () => {
    const hero = { primaryLabelKa: "", primaryLabelEn: "Contact", primaryLabelRu: "", facts: [] };
    assert.equal(getField(hero, "primary.label", "en"), "Contact");
    assert.equal(getField(hero, "facts.3.value", "en"), undefined);
  });
});

describe("setField", () => {
  it("sets one item's Russian title and nothing else", () => {
    const points = { key: "p", type: "points", titleKa: "ka", titleEn: "en", titleRu: "", items: [point("a", "one"), point("b", "two"), point("c", "three")] };
    const before = structuredClone(points);
    const next = setField(points, "items.1.title", "ru", "X");
    assert.equal(next.items[1]!.titleRu, "X");
    assert.deepEqual({ ...next, items: next.items.map((p, i) => (i === 1 ? { ...p, titleRu: "" } : p)) }, before);
    // The other items keep their order and languages, and the original is untouched.
    assert.deepEqual(next.items.map((p) => p.key), ["a", "b", "c"]);
    assert.equal(next.items[1]!.titleKa, "two ka");
    assert.deepEqual(points, before);
    assert.equal(next.items[0], points.items[0]);
  });

  it("sets a top-level field and a mapped label", () => {
    const hero = { key: "h", titleKa: "a", titleEn: "b", titleRu: "c", primaryLabelKa: "", primaryLabelEn: "", primaryLabelRu: "", facts: [] };
    assert.equal(setField(hero, "title", "ka", "new").titleKa, "new");
    const next = setField(hero, "primary.label", "en", "Call");
    assert.equal(next.primaryLabelEn, "Call");
    assert.equal(next.primaryLabelKa, "");
    assert.equal(next.facts, hero.facts);
  });

  it("works on the teaser's points and figures", () => {
    const teaser = { points: [point("a", "one")], stats: [{ key: "s", valueKa: "1", valueEn: "", valueRu: "", labelKa: "", labelEn: "", labelRu: "" }], linkLabelKa: "", linkLabelEn: "", linkLabelRu: "" };
    assert.equal(setField(teaser, "stats.0.value", "en", "15+").stats[0]!.valueEn, "15+");
    assert.equal(setField(teaser, "points.0.body", "ka", "ტექსტი").points[0]!.bodyKa, "ტექსტი");
    assert.equal(setField(teaser, "link.label", "ru", "Ещё").linkLabelRu, "Ещё");
  });

  it("leaves the section as it is when the item doesn't exist", () => {
    const faq = { items: [{ key: "q", qKa: "", qEn: "", qRu: "", aKa: "", aEn: "", aRu: "" }] };
    assert.equal(setField(faq, "items.4.q", "en", "Why?"), faq);
  });
});
