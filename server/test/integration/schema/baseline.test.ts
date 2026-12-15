import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDatabase } from "../../../src/lib/db.js";
import { resetDb } from "../../helpers/db.js";

/**
 * The rows the migration itself creates, so every environment (including production)
 * starts with settings, the five built-in pages and today's menu (DATABASE_DESIGN §3.8–3.10).
 * Read-only, but other test files may have left rows behind, so it starts from a reset
 * (which restores exactly what the migration created).
 */

const db = createDatabase(inject("databaseUrl"));
const prisma = db.prisma;
beforeAll(() => resetDb());
afterAll(() => db.disconnect());

describe("baseline rows created by the migration", () => {
  it("creates the single settings row with the real company details", async () => {
    const settings = await prisma.siteSettings.findMany();

    expect(settings).toHaveLength(1);
    expect(settings[0]).toMatchObject({
      id: 1,
      companyName: "MANI DEVELOPMENT",
      email: "info@manidevelopment.ge",
      taglineKa: "კერძო სახლების მშენებლობა",
      taglineEn: "Private house construction",
      // The contact details of the design mockup (migration 20261209150000_mockup_redesign_content).
      phone: "+995 568 200 900",
      addressKa: "თბილისი, საქართველო",
      whatsappNumber: "995568200900",
      messengerUsername: "manidevelopment1", // 20261215140000_messenger_username
      gtmContainerId: "",
    });
  });

  it("creates the five built-in pages, published, with Georgian and English headings", async () => {
    const pages = await prisma.page.findMany({ orderBy: { slug: "asc" } });

    expect(pages.map((p) => [p.systemKey, p.slug, p.kind, p.isPublished])).toEqual([
      ["about", "about", "SYSTEM", true],
      ["contact", "contact", "SYSTEM", true],
      ["home", "home", "SYSTEM", true],
      ["projects", "projects", "SYSTEM", true],
      ["services", "services", "SYSTEM", true],
    ]);
    for (const p of pages) {
      expect(p.titleKa.length).toBeGreaterThan(0);
      expect(p.titleEn?.length).toBeGreaterThan(0);
      expect(p.publishedAt).not.toBeNull();
    }
    expect(pages.find((p) => p.systemKey === "home")?.titleKa).toBe("შექმნილი გამძლეობისთვის");
  });

  it("recreates today's header and footer menus: the design's top menu, the footer's built-in pages", async () => {
    const items = await prisma.navigationItem.findMany({
      orderBy: [{ location: "asc" }, { position: "asc" }],
      include: { page: { select: { systemKey: true } } },
    });
    const menu = (location: "HEADER" | "FOOTER") =>
      items.filter((i) => i.location === location && i.visible).map((i) => [i.page?.systemKey ?? i.url, i.labelKa, i.labelEn]);

    // The design's top menu (the website adds Home before it and Contacts after it); the earlier
    // links are kept, hidden.
    expect(menu("HEADER")).toEqual([
      ["/#services", "სერვისები", "Services"],
      ["about", "ჩვენს შესახებ", "About"],
    ]);
    expect(menu("FOOTER")).toEqual([
      ["home", "მთავარი", "Home"],
      ["services", "მომსახურება", "Services"],
      ["projects", "პროექტები", "Projects"],
      ["about", "ჩვენს შესახებ", "About"],
      ["contact", "კონტაქტი", "Contact"],
    ]);
    expect(items.filter((i) => i.location === "FOOTER").every((i) => i.visible && i.url === null)).toBe(true);
  });

  it("creates no content: projects, media and users start empty", async () => {
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.mediaAsset.count()).toBe(0);
    expect(await prisma.adminUser.count()).toBe(0);
  });
});
