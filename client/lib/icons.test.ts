// Run with `npm test`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ICONS, isIconName } from "./icons.ts";
import { cleanElementStyle, iconStyle } from "./style.ts";

describe("icon library", () => {
  it("is the one the API accepts", () => {
    const source = readFileSync(new URL("../../server/src/modules/content/style.ts", import.meta.url), "utf8");
    const list = /ICON_NAMES = \[([^\]]*)\]/.exec(source)![1]!;
    assert.deepEqual([...list.matchAll(/"([a-z]+)"/g)].map((m) => m[1]), ICONS.map((i) => i.name));
  });

  it("an icon's look: its drawing, color and size", () => {
    assert.deepEqual(cleanElementStyle({ icon: "house", size: 150, color: "#ABCDEF" }), { icon: "house", size: 150, color: "#abcdef" });
    assert.equal(cleanElementStyle({ icon: "<svg>" }), undefined);
    const photo = { id: "p1", src: "https://media.example.com/media/p1.png" };
    assert.deepEqual(cleanElementStyle({ photo: { ...photo, alt: "x" } as never }), { photo });
    for (const src of ["javascript:alert(1)", "//evil.example"]) assert.equal(cleanElementStyle({ photo: { id: "p1", src } }), undefined);
    assert.deepEqual(iconStyle({ icon: "house", size: 150 }), { zoom: 1.5 });
    assert.equal(iconStyle({ icon: "house" }), undefined);
    assert.equal(isIconName("house"), true);
    assert.equal(isIconName("toString"), false);
  });
});
