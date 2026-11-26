// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_SECTION_STYLE, cleanSectionStyle, isCustomStyle } from "./style.ts";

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
