// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BAND_BACKGROUND, BAND_TEXT, DEFAULT_PAGE_STYLE, DEFAULT_SECTION_STYLE, SITE_BACKGROUND, SITE_TEXT, cleanSectionStyle, contrastRatio, isCustomStyle, pageColorStyle, sectionColors } from "./style.ts";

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
