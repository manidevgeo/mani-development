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
      look: "story",
      points: [],
      stats: [],
      linkLabelKa: "",
      linkLabelEn: "",
      linkLabelRu: "",
      linkHref: "",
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

  it("previews the home opening in Russian, with English where Russian is empty, and buttons only with a label and a link", () => {
    const hero = {
      key: "h",
      type: "hero",
      taglineKa: "აშენებულია",
      taglineEn: "Built To Last",
      taglineRu: "",
      titleKa: "სახლები",
      titleEn: "Homes",
      titleRu: "Дома",
      leadKa: "ტექსტი",
      leadEn: "Lead",
      leadRu: "",
      primaryLabelKa: "დაგვიკავშირდით",
      primaryLabelEn: "Contact us",
      primaryLabelRu: "",
      primaryHref: "/contact",
      secondaryLabelKa: "პროექტები",
      secondaryLabelEn: "",
      secondaryLabelRu: "",
      secondaryHref: "",
      facts: [
        { key: "f1", labelKa: "წელი", labelEn: "Years", labelRu: "Лет", valueKa: "15", valueEn: "", valueRu: "" },
        { key: "f2", labelKa: "სახლი", labelEn: "Homes", labelRu: "", valueKa: "120", valueEn: "120+", valueRu: "" },
      ],
      images: [photo],
      style,
    } as Section;
    assert.deepEqual(toPreviewBlock(hero, "ru"), {
      id: "h",
      type: "hero",
      tagline: "Built To Last",
      title: "Дома",
      lead: "Lead",
      primary: { label: "Contact us", href: "/contact" },
      secondary: null,
      facts: [
        { label: "Лет", value: "15" },
        { label: "Homes", value: "120+" },
      ],
      photos: [photo],
      style,
    });
  });

  it("keeps the built-in photo of the services overview by its key", () => {
    const overview = {
      key: "so",
      type: "servicesOverview",
      image: null,
      imageKey: "villa-modern-white",
      imageAltKa: "ვილა",
      imageAltEn: "A villa",
      imageAltRu: "",
      eyebrowKa: "სერვისები",
      eyebrowEn: "",
      eyebrowRu: "",
      titleKa: "რას ვაკეთებთ",
      titleEn: "What we do",
      titleRu: "",
      leadKa: "",
      leadEn: "",
      leadRu: "",
      linkLabelKa: "ყველა",
      linkLabelEn: "All services",
      linkLabelRu: "",
      style,
    } as Section;
    assert.deepEqual(toPreviewBlock(overview, "en"), {
      id: "so",
      type: "servicesOverview",
      eyebrow: "სერვისები",
      title: "What we do",
      lead: "",
      linkLabel: "All services",
      image: null,
      imageKey: "villa-modern-white",
      imageAlt: "A villa",
      style,
    });
  });

  it("keeps a teaser's points in order with its figures and link", () => {
    const point = (key: string, titleKa: string) => ({ key, titleKa, titleEn: "", titleRu: "", bodyKa: `${titleKa} ტექსტი`, bodyEn: "", bodyRu: "" });
    const teaser = {
      key: "ft",
      type: "feature",
      image: null,
      imageKey: "site-team",
      imageSide: "left",
      imageAltKa: "",
      imageAltEn: "",
      imageAltRu: "",
      eyebrowKa: "",
      eyebrowEn: "",
      eyebrowRu: "",
      titleKa: "ჩვენ შესახებ",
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
      look: "teaser",
      points: [point("1", "ერთი"), point("2", "ორი"), point("3", "სამი")],
      stats: [{ key: "s1", valueKa: "15", valueEn: "", valueRu: "", labelKa: "წელი", labelEn: "Years", labelRu: "" }],
      linkLabelKa: "მეტი",
      linkLabelEn: "More",
      linkLabelRu: "",
      linkHref: "/about",
      style,
    } as Section;
    const preview = toPreviewBlock(teaser, "en");
    assert.ok(preview && preview.type === "feature");
    assert.equal(preview.look, "teaser");
    assert.deepEqual(
      preview.points.map((p) => p.title),
      ["ერთი", "ორი", "სამი"],
    );
    assert.equal(preview.points[2]!.body, "სამი ტექსტი");
    assert.deepEqual(preview.stats, [{ value: "15", label: "Years" }]);
    assert.deepEqual(preview.link, { label: "More", href: "/about" });
  });

  it("keeps an empty story, its empty link and the hero's empty buttons while editing", () => {
    const blank = (name: string) => ({ [`${name}Ka`]: "", [`${name}En`]: "", [`${name}Ru`]: "" });
    const story = {
      key: "f",
      type: "feature",
      image: null,
      imageKey: null,
      imageSide: "left",
      ...blank("imageAlt"),
      ...blank("eyebrow"),
      ...blank("title"),
      docKa: null,
      docEn: null,
      docRu: null,
      ...blank("quote"),
      ...blank("quoteSource"),
      look: "teaser",
      points: [{ key: "p", titleKa: "", titleEn: "", titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "" }],
      stats: [],
      ...blank("linkLabel"),
      linkHref: "",
      style,
    } as unknown as Section;
    assert.equal(toPreviewBlock(story, "en"), null);
    const editing = toPreviewBlock(story, "en", { editing: true });
    assert.ok(editing && editing.type === "feature");
    assert.deepEqual(editing.link, { label: "", href: "" });
    assert.deepEqual(editing.points, [{ title: "", body: "" }]);

    const hero = { key: "h", type: "hero", ...blank("tagline"), ...blank("title"), ...blank("lead"), ...blank("primaryLabel"), primaryHref: "/contact", ...blank("secondaryLabel"), secondaryHref: "", facts: [], images: [], style } as unknown as Section;
    const shown = toPreviewBlock(hero, "ru");
    assert.ok(shown && shown.type === "hero");
    assert.equal(shown.primary, null);
    const edited = toPreviewBlock(hero, "ru", { editing: true });
    assert.ok(edited && edited.type === "hero");
    assert.deepEqual(edited.primary, { label: "", href: "/contact" });
    assert.deepEqual(edited.secondary, { label: "", href: "" });
  });

  it("previews the home live sections so the editor shows their placeholder", () => {
    const featured = { key: "fp", type: "featuredProjects", eyebrowKa: "პროექტები", eyebrowEn: "Projects", eyebrowRu: "", titleKa: "რჩეული", titleEn: "", titleRu: "Избранное", style } as Section;
    assert.deepEqual(toPreviewBlock(featured, "ru"), { id: "fp", type: "featuredProjects", eyebrow: "Projects", title: "Избранное", style });
    assert.deepEqual(toPreviewBlock({ key: "sl", type: "slider", style } as Section, "en"), { id: "sl", type: "slider", style });
    assert.deepEqual(toPreviewBlock({ key: "te", type: "testimonials", eyebrowKa: "შეფასებები", eyebrowEn: "", eyebrowRu: "", style } as Section, "en"), { id: "te", type: "testimonials", eyebrow: "შეფასებები", style });
    assert.deepEqual(toPreviewBlock({ key: "rv", type: "reviews", titleKa: "მიმოხილვები", titleEn: "Reviews", titleRu: "", style } as Section, "ka"), { id: "rv", type: "reviews", title: "მიმოხილვები", style });
  });

  it("previews the project list and the contact section, the contact texts in the edited language", () => {
    assert.deepEqual(toPreviewBlock({ key: "px", type: "projectsExplorer", style } as Section, "ru"), { id: "px", type: "projectsExplorer", style });
    const card = { key: "c1", source: "custom", icon: "info", titleKa: "საწყობი", titleEn: "Warehouse", titleRu: "", textKa: "რუსთავი", textEn: "", textRu: "", linkHref: " " };
    const contact = { key: "ct", type: "contact", detailsLabelKa: "კონტაქტი", detailsLabelEn: "Contact information", detailsLabelRu: "", formTitleKa: "მოგვწერეთ", formTitleEn: "", formTitleRu: "Напишите нам", cards: [card], showMap: false, showRequest: true, style } as Section;
    const shown = { cards: [{ source: "custom", icon: "info", title: "Warehouse", text: "რუსთავი", href: null }], showMap: false, showRequest: true };
    assert.deepEqual(toPreviewBlock(contact, "ru"), { id: "ct", type: "contact", detailsLabel: "Contact information", formTitle: "Напишите нам", ...shown, style });
    assert.deepEqual(toPreviewBlock(contact, "en"), { id: "ct", type: "contact", detailsLabel: "Contact information", formTitle: "მოგვწერეთ", ...shown, style });
  });
});
