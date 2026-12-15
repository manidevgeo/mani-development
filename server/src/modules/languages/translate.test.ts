import { describe, expect, it } from "vitest";
import { applyTranslations, collectTexts, hashSource, isTranslatable } from "./translate.js";

describe("isTranslatable", () => {
  it("takes visitor-facing text", () => {
    expect(isTranslatable("title", "Consultation")).toBe(true);
    expect(isTranslatable(null, "Site and plot assessment")).toBe(true);
    expect(isTranslatable("label", "კონსულტაცია")).toBe(true);
  });

  it("leaves addresses, ids, codes and numbers alone", () => {
    expect(isTranslatable("slug", "Consultation")).toBe(false);
    expect(isTranslatable("href", "/services")).toBe(false);
    expect(isTranslatable("coverUrl", "Anything")).toBe(false);
    expect(isTranslatable("title", "https://example.com/x")).toBe(false);
    expect(isTranslatable("title", "019378a2-7c1e-7cc1-8f2e-5a0f3e2d1c4b")).toBe(false);
    expect(isTranslatable("title", "2026-12-14")).toBe(false);
    expect(isTranslatable("look", "night")).toBe(false);
    expect(isTranslatable("value", "+995 555 12 34 56")).toBe(false);
    expect(isTranslatable("title", "   ")).toBe(false);
  });
});

describe("collectTexts and applyTranslations", () => {
  const body = {
    items: [
      { id: "019378a2-7c1e-7cc1-8f2e-5a0f3e2d1c4b", slug: "consultation", title: "Consultation", features: ["Budget", "Budget", "Risk"] },
      { id: "x", slug: "design", title: "Design", doc: { type: "doc", content: [{ type: "text", text: "Consultation" }] } },
    ],
    phone: "+995 555 12 34 56",
  };

  it("collects each text once", () => {
    expect(collectTexts(body).sort()).toEqual(["Budget", "Consultation", "Design", "Risk"]);
  });

  it("swaps translated texts everywhere they appear and keeps the rest", () => {
    const out = applyTranslations(body, new Map([["Consultation", "Beratung"], ["Budget", "Kosten"]]));
    expect(out.items[0]!).toMatchObject({ slug: "consultation", title: "Beratung", features: ["Kosten", "Kosten", "Risk"] });
    expect(out.items[1]!.doc!.content[0]).toEqual({ type: "text", text: "Beratung" });
    expect(out.items[1]!.title).toBe("Design");
    expect(out.phone).toBe(body.phone);
    // The original answer is not changed.
    expect(body.items[0]!.title).toBe("Consultation");
  });

  it("hashes sources stably", () => {
    expect(hashSource("Consultation")).toHaveLength(64);
    expect(hashSource("Consultation")).toBe(hashSource("Consultation"));
  });
});
