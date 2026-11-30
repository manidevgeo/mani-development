// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractIframeSrc, isAllowedFrameSrc, parseVideoUrl } from "./embeds.ts";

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

describe("parseVideoUrl (same rules as the API)", () => {
  it("reads a YouTube video in its common link forms", () => {
    for (const url of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", "https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/embed/dQw4w9WgXcQ"]) {
      assert.deepEqual(parseVideoUrl(url), { provider: "youtube", id: "dQw4w9WgXcQ" }, url);
    }
    assert.deepEqual(parseVideoUrl("https://vimeo.com/123456789"), { provider: "vimeo", id: "123456789" });
  });

  it("refuses channel, playlist and other non-video links", () => {
    for (const url of ["https://www.youtube.com/@channel", "https://www.youtube.com/playlist?list=PL123", "https://www.youtube.com/watch", "https://vimeo.com/channels/staffpicks", "https://evil.test/watch?v=dQw4w9WgXcQ"]) {
      assert.equal(parseVideoUrl(url), null, url);
    }
  });
});
