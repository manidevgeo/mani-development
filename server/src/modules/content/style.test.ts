import { describe, expect, it } from "vitest";
import { blockStyle, blockStyleInput, pageStyle, pageStyleInput } from "./style.js";

describe("styles of single texts and containers", () => {
  it("keeps only what differs from the design", () => {
    const elements = {
      title: { color: "#AABBCC", size: 120, italic: false, weight: null },
      "items.2.body": { underline: true, align: "center", size: 100 },
      "items.2": { background: "#112233" },
      lead: { color: null, italic: false },
    };
    expect(blockStyle({ elements }).elements).toEqual({
      title: { color: "#aabbcc", size: 120 },
      "items.2.body": { underline: true, align: "center" },
      "items.2": { background: "#112233" },
    });
    expect(pageStyle({ elements: { headline: { color: "#aabbcc" } } }).elements).toEqual({ headline: { color: "#aabbcc" } });
  });

  it("leaves the key out when there are none, so older pages and history compare equal", () => {
    expect(blockStyle({ elements: { title: { color: null } } })).toEqual(blockStyle({}));
    expect("elements" in blockStyle({})).toBe(false);
    expect("elements" in pageStyle({ elements: {} })).toBe(false);
  });

  it("keeps a container's size and the photos added to it, without what the answer adds", () => {
    const id = "01a23bba-0000-7000-8000-000000000001";
    const elements = { section: { height: 600 }, "items.0": { width: 50, span: "two", pad: 0, images: [{ id, place: "free", size: 40, x: 0, y: 100, align: null, src: "https://x/y.png", w: 1, h: 1, alt: "" }] }, note: { images: [] } };
    expect(blockStyle({ elements }).elements).toEqual({ section: { height: 600 }, "items.0": { width: 50, span: "two", pad: 0, images: [{ id, place: "free", size: 40, x: 0, y: 100 }] } });
  });

  it.each([
    [{ title: { width: 101 } }],
    [{ title: { height: 99999 } }],
    [{ title: { span: "3" } }],
    [{ title: { images: [{ id: "x", place: "top" }] } }],
    [{ title: { images: [{ id: "01a23bba-0000-7000-8000-000000000001", place: "outside" }] } }],
    [{ title: { color: "red" } }],
    [{ title: { background: "url(x)" } }],
    [{ title: { size: 1000 } }],
    [{ title: { fontFamily: "x" } }],
    [{ "title;x": { color: "#112233" } }],
    [{ "items..title": { color: "#112233" } }],
  ])("refuses %j", (elements) => {
    expect(blockStyleInput.safeParse({ elements }).success).toBe(false);
    expect(pageStyleInput.safeParse({ elements }).success).toBe(false);
  });
});
