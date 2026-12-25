// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BAND_BACKGROUND, BAND_TEXT, DEFAULT_PAGE_STYLE, DEFAULT_SECTION_STYLE, SITE_BACKGROUND, SITE_TEXT, boxProps, cleanSectionStyle, contrastRatio, isCustomStyle, cleanElements, docStyle, pageColorStyle, patchElement, sectionColors, textStyle } from "./style.ts";

const photo = { id: "p", place: "free", size: 40, x: 0, y: 100, src: "https://x.test/a.png", w: 800, h: 600, alt: "" } as const;

describe("a container's size and photos", () => {
  it("keeps only valid parts", () => {
    const cleaned = cleanElements({ card: { width: 50, height: 5, span: "nine", pad: 0, images: [photo, { ...photo, src: "javascript:alert(1)" }, { ...photo, place: "outside" }] } });
    assert.deepEqual(cleaned, { card: { width: 50, pad: 0, images: [photo] } });
  });

  it("marks the element for globals.css, and adds nothing to an untouched one", () => {
    assert.deepEqual(boxProps(undefined), {});
    assert.deepEqual(boxProps({ width: 100 }), {});
    assert.deepEqual(boxProps({ background: "#111111", width: 50, height: 300, align: "center", span: "full", images: [photo] }, { minHeight: 5 }), {
      style: { minHeight: 5, background: "#111111", "--box-h": "300px", "--box-w": "50%" },
      "data-box": "h w center full img",
    });
    assert.equal(boxProps({ height: 300 }, undefined, "frame")["data-box"], "frame");
  });

  it("draws a text as a container only once it has space around it", () => {
    assert.equal(textStyle({ background: "#111111" }), undefined);
    const style = textStyle({ background: "#111111", pad: 0, width: 40, align: "right" })!;
    assert.deepEqual([style.display, style.background, style.padding, style.marginInlineStart], ["block", "#111111", 0, "auto"]);
  });
});

describe("isCustomStyle", () => {
  it("is false for a section nobody styled (the Style panel stays closed)", () => {
    assert.equal(isCustomStyle(DEFAULT_SECTION_STYLE), false);
    assert.equal(isCustomStyle(cleanSectionStyle({})), false);
  });

  it("is true once a look was chosen, including the dark band and hiding", () => {
    assert.equal(isCustomStyle({ ...DEFAULT_SECTION_STYLE, surface: "night" }), true);
    assert.equal(isCustomStyle({ ...DEFAULT_SECTION_STYLE, hidden: true }), true);
    assert.equal(isCustomStyle({ ...DEFAULT_SECTION_STYLE, align: "center" }), true);
  });
});

describe("sectionColors (the contrast check)", () => {
  it("is the concrete and its text by default, and the band's own colors on a dark band", () => {
    assert.deepEqual(sectionColors(DEFAULT_SECTION_STYLE, DEFAULT_PAGE_STYLE), { text: SITE_TEXT, background: SITE_BACKGROUND });
    assert.deepEqual(sectionColors({ ...DEFAULT_SECTION_STYLE, surface: "night" }, DEFAULT_PAGE_STYLE), { text: BAND_TEXT, background: BAND_BACKGROUND });
    // Both defaults read well (WCAG AA).
    assert.ok(contrastRatio(SITE_TEXT, SITE_BACKGROUND) >= 4.5);
    assert.ok(contrastRatio(BAND_TEXT, BAND_BACKGROUND) >= 4.5);
  });

  it("takes the page's colors, except on a dark band, and the section's own over both", () => {
    const page = { background: "#ffffff", textColor: "#333333", accent: null };
    assert.deepEqual(sectionColors(DEFAULT_SECTION_STYLE, page), { text: "#333333", background: "#ffffff" });
    assert.deepEqual(sectionColors({ ...DEFAULT_SECTION_STYLE, surface: "night" }, page), { text: BAND_TEXT, background: BAND_BACKGROUND });
    assert.deepEqual(sectionColors({ ...DEFAULT_SECTION_STYLE, surface: "night", background: "#000000", textColor: "#eeeeee" }, page), { text: "#eeeeee", background: "#000000" });
  });
});

describe("pageColorStyle", () => {
  it("makes the accent the link text color too", () => {
    assert.deepEqual(pageColorStyle({ ...DEFAULT_PAGE_STYLE, accent: "#3a2d10" }), { "--accent": "#3a2d10", "--accent-hover": "#3a2d10", "--accent-fg": "#3a2d10" });
  });
});

describe("element looks", () => {
  it("keeps only valid parts that differ from the design", () => {
    assert.deepEqual(cleanElements({ title: { color: "#ABCDEF", size: 100, italic: false, junk: 1 }, lead: { size: 999 }, note: null }), { title: { color: "#abcdef" } });
    assert.deepEqual(cleanSectionStyle({}), DEFAULT_SECTION_STYLE);
    assert.equal(isCustomStyle(cleanSectionStyle({ elements: { title: { size: 120 } } } as never)), true);
  });

  it("an element's entry goes away with its last own part", () => {
    const one = patchElement(undefined, "title", { color: "#111111", size: 120 });
    assert.deepEqual(one, { title: { color: "#111111", size: 120 } });
    assert.deepEqual(patchElement(one, "title", { color: null }), { title: { size: 120 } });
    assert.equal(patchElement(one, "title", { color: null, size: 100 }), undefined);
  });

  it("sizes are relative to the design's, and nothing is written for a text without a look", () => {
    assert.equal(textStyle(undefined), undefined);
    assert.equal(textStyle({ background: "#111111" }), undefined);
    assert.deepEqual(textStyle({ size: 150, align: "right" }), { fontSize: "1.5em", display: "block", textAlign: "end" });
    assert.deepEqual(docStyle({ size: 80 }), { "--doc-size": "0.8em" });
  });
});
