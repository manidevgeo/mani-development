import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isResizableMedia, resizedMediaUrl } from "./media-image.ts";

const BASE = "https://media.manidevelopment.ge";

describe("uploaded photo resizing", () => {
  it("asks Cloudflare for a copy at the drawn width", () => {
    assert.equal(
      resizedMediaUrl(`${BASE}/media/abc.jpg`, 640, 80, BASE),
      `${BASE}/cdn-cgi/image/width=640,quality=80,format=auto/media/abc.jpg`,
    );
    assert.equal(resizedMediaUrl(`${BASE}/media/abc.jpg`, 320, undefined, BASE), `${BASE}/cdn-cgi/image/width=320,quality=75,format=auto/media/abc.jpg`);
  });

  it("leaves other addresses alone", () => {
    for (const src of ["/images/house-1.jpg", "http://localhost:4000/media/abc.png", "https://media.manidevelopment.ge.evil.com/a.jpg"]) {
      assert.equal(isResizableMedia(src, BASE), false, src);
      assert.equal(resizedMediaUrl(src, 640, 80, BASE), src);
    }
  });

  it("doesn't resize an address that is already a sized copy", () => {
    assert.equal(isResizableMedia(`${BASE}/cdn-cgi/image/width=640/media/abc.jpg`, BASE), false);
  });

  it("resizes nothing when the media address isn't set", () => {
    assert.equal(isResizableMedia(`${BASE}/media/abc.jpg`, ""), false);
  });
});
