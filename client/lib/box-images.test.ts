// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addedPath, freePosition, photoSize, readAddedPath, recommendedPlace, startingLook } from "./box-images.ts";

describe("where a photo is recommended", () => {
  it("fills the empty part of a container made taller, without making it grow", () => {
    const room = { width: 400, height: 600, free: 300 };
    assert.equal(recommendedPlace(room), "bottom");
    assert.deepEqual(startingLook("bottom", room), { size: 100, height: 276 });
    assert.deepEqual(photoSize("bottom", room), { width: 800, height: 600 });
  });

  it("sets it freely in an empty stretch between the texts", () => {
    const room = { width: 400, height: 500, free: 0, gap: { top: 200, height: 232 } };
    assert.equal(recommendedPlace(room), "free");
    const look = startingLook("free", room);
    assert.equal(look.height, 200);
    // Its top edge stands 16px into the stretch: (200 + 16) of the 300px it can move.
    assert.equal(look.y, 72);
  });

  it("is beside the text in a wide container, and above it in a narrow one", () => {
    assert.equal(recommendedPlace({ width: 1100, height: 160, free: 0 }), "end");
    assert.equal(recommendedPlace({ width: 360, height: 240, free: 20 }), "top");
  });
});

describe("a photo dragged in its container", () => {
  it("stands in percent of the room it can move in, and never leaves the container", () => {
    const box = { width: 500, height: 300 };
    const own = { width: 100, height: 100 };
    assert.deepEqual(freePosition(box, own, 200, 100), { x: 50, y: 50 });
    assert.deepEqual(freePosition(box, own, -40, 900), { x: 0, y: 100 });
    assert.deepEqual(freePosition(box, { width: 500, height: 100 }, 30, 0), { x: 0, y: 0 });
  });

  it("is named by its container and number", () => {
    assert.deepEqual(readAddedPath(addedPath("service.a#b.card", 2)), { box: "service.a#b.card", index: 2 });
  });
});
