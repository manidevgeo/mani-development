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

  it.each([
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
