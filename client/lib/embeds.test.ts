// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractIframeSrc, isAllowedFrameSrc } from "./embeds.ts";

describe("extractIframeSrc", () => {
  it("keeps only the address from pasted Google Maps embed code", () => {
    const code = '<iframe src="https://www.google.com/maps/embed?pb=a&amp;b" width="600" height="450" style="border:0;" allowfullscreen=""></iframe>';
    assert.equal(extractIframeSrc(code), "https://www.google.com/maps/embed?pb=a&b");
  });

  it("returns a plain address trimmed", () => {
    assert.equal(extractIframeSrc("  https://youtu.be/dQw4w9WgXcQ \n"), "https://youtu.be/dQw4w9WgXcQ");
  });
});

describe("isAllowedFrameSrc", () => {
  it("allows the three frame sources the API builds", () => {
    assert.equal(isAllowedFrameSrc("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), true);
    assert.equal(isAllowedFrameSrc("https://player.vimeo.com/video/123456?dnt=1"), true);
    assert.equal(isAllowedFrameSrc("https://www.google.com/maps/embed?pb=abc"), true);
  });

  it("refuses anything else", () => {
    for (const src of ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://evil.test/maps/embed", "javascript:alert(1)", "https://www.google.com.evil.test/maps/embed"]) {
      assert.equal(isAllowedFrameSrc(src), false, src);
    }
  });
});
