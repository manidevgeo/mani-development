// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Section } from "../components/admin/PageSections.tsx";
import { DEFAULT_SECTION_STYLE } from "./style.ts";
import { toPreviewBlock } from "./section-preview.ts";

const style = DEFAULT_SECTION_STYLE;
const photo = { id: "p1", src: "/media/p1.webp", alt: "", width: 1600, height: 900 } as never;

describe("toPreviewBlock", () => {
  it("shows a quote in Russian with the Georgian text when nothing else is written", () => {
    const quote = { key: "q", type: "quote", textKa: "ციტატა", textEn: "", textRu: "", sourceKa: "", sourceEn: "", sourceRu: "", style } as Section;
    assert.deepEqual(toPreviewBlock(quote, "ru"), { id: "q", type: "quote", text: "ციტატა", source: "", style });
  });

  it("shows a button in Russian with the English label when there is no Russian one", () => {
    const button = { key: "b", type: "button", items: [{ key: "i", labelKa: "დარეკე", labelEn: "Call", labelRu: "", href: "tel:+995", look: "primary", newTab: false }], style } as Section;
    const preview = toPreviewBlock(button, "ru");
    assert.deepEqual(preview && "items" in preview ? preview.items : null, [{ label: "Call", href: "tel:+995", look: "primary", newTab: false }]);
  });

  it("leaves out empty list points", () => {
    const list = { key: "l", type: "list", ordered: false, items: [{ key: "1", textKa: "ერთი", textEn: "", textRu: "" }, { key: "2", textKa: " ", textEn: "", textRu: "" }], style } as Section;
    assert.deepEqual(toPreviewBlock(list, "ka"), { id: "l", type: "list", ordered: false, items: ["ერთი"], style });
  });

  it("keeps column elements in order and drops an image element without a photo", () => {
    const columns = {
      key: "c",
      type: "columns",
      columns: [
        { key: "c1", items: [{ key: "h", type: "heading", level: 3, textKa: "სათაური", textEn: "Title", textRu: "" }, { key: "i", type: "image", image: null, captionKa: "", captionEn: "", captionRu: "" }] },
        { key: "c2", items: [{ key: "i2", type: "image", image: photo, captionKa: "ფოტო", captionEn: "", captionRu: "" }] },
      ],
      style,
    } as Section;
    const preview = toPreviewBlock(columns, "en");
    assert.ok(preview && preview.type === "columns");
    assert.deepEqual(preview.columns[0]!.items, [{ type: "heading", level: 3, text: "Title" }]);
    assert.deepEqual(preview.columns[1]!.items, [{ type: "image", image: photo, caption: "ფოტო" }]);
  });

  it("has no preview for a video (the editor shows a placeholder)", () => {
    const video = { key: "v", type: "video", url: "https://youtu.be/dQw4w9WgXcQ", captionKa: "", captionEn: "", captionRu: "", style } as Section;
    assert.equal(toPreviewBlock(video, "en"), null);
  });
});
