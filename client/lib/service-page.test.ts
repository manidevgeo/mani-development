// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { otherServices, serviceMetaDescription, serviceParagraphs } from "./service-page.ts";

const base = { summary: "Interior and exterior waterproofing", description: "Interior and exterior waterproofing", features: ["Basements", "Terraces"] };

describe("serviceParagraphs", () => {
  it("leaves out a description that repeats the summary, and splits the rest at line breaks", () => {
    assert.deepEqual(serviceParagraphs(base), []);
    assert.deepEqual(serviceParagraphs({ ...base, description: "One.\n\nTwo.\r\nThree." }), ["One.", "Two.", "Three."]);
  });
});

describe("serviceMetaDescription", () => {
  it("adds what's included when the description repeats the summary", () => {
    assert.equal(serviceMetaDescription(base), "Interior and exterior waterproofing. Basements, Terraces");
    assert.equal(serviceMetaDescription({ ...base, features: [] }), "Interior and exterior waterproofing");
  });

  it("uses a description of its own, cut at a word", () => {
    assert.equal(serviceMetaDescription({ ...base, description: "We keep water out." }), "We keep water out.");
    const long = serviceMetaDescription({ ...base, description: "word, ".repeat(60) });
    assert.ok(long.length <= 160);
    assert.match(long, /word…$/);
  });
});

describe("otherServices", () => {
  const all = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const ids = (id: string) => otherServices(all, id).map((s) => s.id).join("");
  it("goes on from the service and wraps around, never listing itself", () => {
    assert.equal(ids("a"), "bcd");
    assert.equal(ids("d"), "eab");
    assert.equal(ids("e"), "abc");
    assert.deepEqual(otherServices([{ id: "a" }], "a"), []);
  });
});
