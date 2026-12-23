import { describe, expect, it } from "vitest";
import { PUBLIC_TAGS, tagsForAdminWrite } from "./revalidate-after-write.js";

describe("tagsForAdminWrite", () => {
  it("maps each kind of admin save to the website content it changes", () => {
    expect(tagsForAdminWrite("PUT", "/settings")).toEqual(["settings"]);
    expect(tagsForAdminWrite("DELETE", "/pages/abc")).toEqual(["pages", "navigation", "sitemap"]);
    expect(tagsForAdminWrite("PUT", "/projects/order")).toEqual(["projects", "sitemap"]);
    expect(tagsForAdminWrite("PUT", "/contact-form")).toEqual(["contact-form"]);
    expect(tagsForAdminWrite("PUT", "/request-form")).toEqual(["request-form"]);
  });

  it("refreshes everything when a photo's description changes (it can show anywhere)", () => {
    expect(tagsForAdminWrite("PATCH", "/media/abc")).toEqual([...PUBLIC_TAGS]);
    expect(PUBLIC_TAGS).toHaveLength(13);
  });

  it("refreshes everything when an added language changes (its texts show anywhere)", () => {
    expect(tagsForAdminWrite("PATCH", "/languages/de/texts")).toEqual([...PUBLIC_TAGS]);
    expect(tagsForAdminWrite("PUT", "/translations")).toEqual([...PUBLIC_TAGS]);
    expect(tagsForAdminWrite("POST", "/translations/lookup")).toEqual([]);
  });

  it("refreshes nothing for uploads, reads, or admin-only data", () => {
    expect(tagsForAdminWrite("POST", "/media/uploads")).toEqual([]);
    expect(tagsForAdminWrite("GET", "/settings")).toEqual([]);
    expect(tagsForAdminWrite("PATCH", "/inquiries/abc")).toEqual([]);
    // Who is emailed about what never shows on the website.
    expect(tagsForAdminWrite("PUT", "/email-notifications")).toEqual([]);
  });
});
