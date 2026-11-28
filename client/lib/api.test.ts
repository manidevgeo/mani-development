// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeIssue } from "./api.ts";

describe("describeIssue", () => {
  it("explains a refused video link and a refused map in plain words", () => {
    assert.equal(describeIssue({ code: "unsupported_video" }), "Paste a link to one YouTube or Vimeo video.");
    assert.equal(describeIssue({ code: "unsupported_embed" }), "Paste the map's embed code from Google Maps (Share → Embed a map).");
  });
});

describe("describeIssue for the home opening", () => {
  it("explains the home opening rules and the one-photo rule in plain words", () => {
    assert.equal(describeIssue({ code: "hero_first_on_home" }), "The opening of the home page must stay first, shown, and only once.");
    assert.equal(describeIssue({ code: "hero_only_on_home" }), "The home opening can only be on the home page.");
    assert.equal(describeIssue({ code: "one_photo_only" }), "Choose either an uploaded photo or the built-in one, not both.");
  });
});
