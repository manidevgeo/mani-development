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

  it("keeps the points in order and picks each one's text per language", () => {
    const point = (key: string, titleKa: string, titleEn: string) => ({ key, titleKa, titleEn, titleRu: "", bodyKa: `${titleKa} ტექსტი`, bodyEn: "", bodyRu: "", extraKa: "", extraEn: "", extraRu: "" });
    const points = {
      key: "p",
      type: "points",
      eyebrowKa: "",
      eyebrowEn: "",
      eyebrowRu: "",
      titleKa: "ღირებულებები",
      titleEn: "Values",
      titleRu: "",
      leadKa: "",
      leadEn: "",
      leadRu: "",
      noteKa: "",
      noteEn: "",
      noteRu: "",
      layout: "side",
      look: "tiles",
      items: [point("1", "ერთი", "One"), point("2", "ორი", ""), point("3", "სამი", "Three")],
      style,
    } as Section;
    const preview = toPreviewBlock(points, "en");
    assert.ok(preview && preview.type === "points");
    assert.equal(preview.title, "Values");
    assert.deepEqual(
      preview.items.map((i) => i.title),
      ["One", "ორი", "Three"],
    );
    assert.equal(preview.items[1]!.body, "ორი ტექსტი");
  });

  it("shows a figure in Russian with the English value when the Russian one is empty", () => {
    const stats = {
      key: "st",
      type: "stats",
      labelKa: "",
      labelEn: "",
      labelRu: "",
      items: [{ key: "1", valueKa: "15 წელი", valueEn: "15 years", valueRu: "", labelKa: "გამოცდილება", labelEn: "Experience", labelRu: "Опыт", noteKa: "", noteEn: "", noteRu: "" }],
      style,
    } as Section;
    const preview = toPreviewBlock(stats, "ru");
    assert.ok(preview && preview.type === "stats");
    assert.deepEqual(preview.items, [{ value: "15 years", label: "Опыт", note: "" }]);
  });

  it("keeps a built-in photo of a story section by its key", () => {
    const feature = {
      key: "f",
      type: "feature",
      image: null,
      imageKey: "drawings",
      imageSide: "left",
      imageAltKa: "ნახაზები",
      imageAltEn: "",
      imageAltRu: "",
      eyebrowKa: "",
      eyebrowEn: "",
      eyebrowRu: "",
      titleKa: "ჩვენი ისტორია",
      titleEn: "",
      titleRu: "",
      docKa: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ტექსტი" }] }] },
      docEn: null,
      docRu: null,
      quoteKa: "",
      quoteEn: "",
      quoteRu: "",
      quoteSourceKa: "",
      quoteSourceEn: "",
      quoteSourceRu: "",
      style,
    } as Section;
    const preview = toPreviewBlock(feature, "en");
    assert.ok(preview && preview.type === "feature");
    assert.equal(preview.image, null);
    assert.equal(preview.imageKey, "drawings");
    assert.equal(preview.imageAlt, "ნახაზები");
    assert.equal(preview.title, "ჩვენი ისტორია");
  });

  it("previews live sections so the editor shows their placeholder", () => {
    const team = { key: "t", type: "team", eyebrowKa: "გუნდი", eyebrowEn: "Team", eyebrowRu: "", titleKa: "ადამიანები", titleEn: "", titleRu: "", style } as Section;
    assert.deepEqual(toPreviewBlock(team, "en"), { id: "t", type: "team", eyebrow: "Team", title: "ადამიანები", style });
    const services = { key: "sl", type: "servicesList", style } as Section;
    assert.deepEqual(toPreviewBlock(services, "ka"), { id: "sl", type: "servicesList", style });
  });
});
