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
