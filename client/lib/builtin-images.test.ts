// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IMAGES } from "../data/images.ts";
import { builtInImage } from "./builtin-images.ts";

describe("builtInImage", () => {
  it("finds a built-in photo by its key", () => {
    assert.deepEqual(builtInImage("drawings"), { src: IMAGES.drawings.src, width: IMAGES.drawings.width, height: IMAGES.drawings.height });
  });

  it("gives nothing for an unknown or malformed key", () => {
    assert.equal(builtInImage("no-such-photo"), null);
    assert.equal(builtInImage("../x"), null);
    assert.equal(builtInImage(null), null);
    assert.equal(builtInImage("constructor"), null);
  });
});
