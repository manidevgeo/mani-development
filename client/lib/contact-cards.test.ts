import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { areDefaultCards, defaultContactCards, linkFromText } from "./contact-cards.ts";

const empty = { titleKa: "", titleEn: "", titleRu: "", textKa: "", textEn: "", textRu: "", linkHref: "" };
const defaults = () => defaultContactCards().map((c) => ({ ...empty, source: c.source, icon: c.icon }));

describe("contact cards", () => {
  it("knows the untouched cards from changed, moved, removed and added ones", () => {
    assert.equal(areDefaultCards(defaults()), true);
    assert.equal(areDefaultCards(defaults().slice(1)), false);
    assert.equal(areDefaultCards([]), false);
    assert.equal(areDefaultCards(defaults().reverse()), false);
    assert.equal(areDefaultCards(defaults().map((c, i) => (i ? c : { ...c, textRu: "+995" }))), false);
    assert.equal(areDefaultCards(defaults().map((c, i) => (i ? c : { ...c, icon: "globe" }))), false);
    assert.equal(areDefaultCards([...defaults(), { ...empty, source: "custom", icon: "info" }]), false);
  });

  it("calls or writes to the number or address typed on the card", () => {
    assert.equal(linkFromText("phone", "+995 555 12 34 56"), "tel:+995555123456");
    assert.equal(linkFromText("phone", "032 2 12 34 56"), "tel:0322123456");
    assert.equal(linkFromText("email", " sales@example.com "), "mailto:sales@example.com");
  });

  it("leaves other texts to the link from Settings", () => {
    for (const text of ["Call us any time", "12345", "", "+995 555 12 34 56\n+995 555 65 43 21"]) assert.equal(linkFromText("phone", text), null, text);
    assert.equal(linkFromText("email", "a@example.com, b@example.com"), null);
    assert.equal(linkFromText("hours", "10 12 14 16 18"), null);
  });
});
