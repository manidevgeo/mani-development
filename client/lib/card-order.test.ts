// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cardIn, inOrder, moveItem } from "./card-order.ts";

describe("the order of cards", () => {
  it("moves one to another's place, either way", () => {
    assert.deepEqual(moveItem(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"]);
    assert.deepEqual(moveItem(["a", "b", "c", "d"], 3, 1), ["a", "d", "b", "c"]);
    const list = ["a", "b"];
    for (const [from, to] of [[0, 0], [-1, 1], [0, 2]] as const) assert.equal(moveItem(list, from, to), list);
  });

  it("knows a section's cards from its other containers", () => {
    const section = { key: "s", type: "cards", items: [{ key: "x" }, { key: "y" }] } as never;
    assert.equal(cardIn(section, "items.y")?.index, 1);
    for (const path of ["items.gone", "items.y.frame", "panel", "", "cards.y"]) assert.equal(cardIn(section, path), null, path);
    assert.equal(cardIn(undefined, "items.y"), null);
  });

  it("keeps ones added meanwhile, and leaves out deleted ones", () => {
    assert.deepEqual(inOrder(["a", "b", "new"], ["b", "gone", "a"]), ["b", "a", "new"]);
  });
});
