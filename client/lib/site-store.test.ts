// Run with `npm test`.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { GoneError, SiteStore, type ShownLanguage } from "./site-store.ts";
import { TranslationDrafts } from "./translation-drafts.ts";

const EN: ShownLanguage = { code: "en", name: "English", added: null };
const RU: ShownLanguage = { code: "ru", name: "Russian", added: null };
const HE: ShownLanguage = { code: "he", name: "Hebrew", added: "en" };

const service = () => ({
  id: "a1", slug: "design", titleKa: "დიზაინი", titleEn: "Design", titleRu: null, summaryKa: "მოკლე", summaryEn: null, summaryRu: null,
  descriptionKa: "აღწერა", descriptionEn: null, descriptionRu: null, featuresKa: ["ა", "ბ"], featuresEn: ["One", "Two"], featuresRu: [] as string[],
  imageId: null, visible: true, image: null, position: 0, updatedAt: "x",
});

const place = () => ({ id: "p1", nameKa: "ბათუმი", nameEn: null, nameRu: null, addressKa: "", addressEn: null, addressRu: null, mapUrl: "", latitude: 41.6, longitude: 41.6 });

describe("SiteStore", () => {
  let server: { services: ReturnType<typeof service>[]; look: { texts: Record<string, Record<string, string>>; styles: Record<string, unknown> }; ui: Record<string, string> };
  let calls: { method: string; path: string; body: unknown }[];
  let level: "edit" | "view";

  const make = async (language = EN) => {
    const drafts = new TranslationDrafts({ languages: async () => [{ code: "he", nativeName: "עברית", shortLabel: "HE", baseLocale: "en" }], lookup: async (s) => s.map(() => ({ texts: {} })), save: async () => {} });
    await drafts.start();
    const store = new SiteStore({
      request: (async (path: string, options: { method?: string; body?: unknown } = {}) => {
        const { method = "GET", body } = options;
        if (method !== "GET") calls.push({ method, path, body });
        if (path === "/api/admin/services") return { items: structuredClone(server.services) };
        if (path === "/api/admin/services/order") return { items: [] };
        if (path.startsWith("/api/admin/services/")) return { ...server.services[0], ...(body as object) };
        if (path === "/api/admin/site-look") return method === "GET" ? structuredClone(server.look) : server.look;
        if (path === "/api/admin/languages") return { items: [{ code: "he", uiStrings: server.ui }] };
        if (path === "/api/admin/settings") return { phone: "1", addressKa: "თბილისი", addressEn: null, addressRu: null, locations: [place()], updatedAt: "x" };
        return {};
      }) as never,
      can: (_area, wanted) => level === "edit" || wanted === "view",
      drafts,
      wording: { ka: { "common:open": "გახსნა" }, en: { "common:open": "Open" }, ru: { "common:open": "Открыть" } },
      language,
    });
    await store.load();
    return { store, drafts };
  };

  beforeEach(() => {
    server = { services: [service()], look: { texts: { ka: {}, en: {}, ru: {} }, styles: {} }, ui: {} };
    calls = [];
    level = "edit";
  });

  it("shows a text in the language edited, with what visitors see while it is empty", async () => {
    const { store } = await make();
    assert.deepEqual(store.read("service.a1.title"), { value: "Design", fallback: "Design", editable: true, maxLength: 80 });
    assert.equal(store.read("service.a1.summary")!.fallback, "მოკლე");
    assert.equal(store.read("service.a1.features.1")!.value, "Two");
    assert.equal(store.read("settings.phone")!.value, "1");
    assert.equal(store.read("service.nobody.title"), null);
  });

  it("edits a location's name in place, in the settings", async () => {
    const { store } = await make();
    assert.equal(store.dirty, false);
    assert.deepEqual(store.read("location.p1.name"), { value: "", fallback: "ბათუმი", editable: true, maxLength: 80 });
    assert.equal(store.read("location.gone.name"), null);
    store.write("location.p1.name", "Batumi");
    assert.deepEqual(await store.save(), []);
    assert.equal(calls.length, 1);
    const sent = calls[0]!.body as { locations: unknown; phone: string };
    assert.deepEqual(sent.locations, [{ ...place(), nameEn: "Batumi" }]);
    assert.equal(sent.phone, "1");
  });

  it("moves a card among its list, and saves the whole list as it is by then", async () => {
    server.services = ["a1", "b2", "c3"].map((id) => ({ ...service(), id }));
    const { store } = await make();
    assert.equal(store.listOf("service.a1.card"), "service");
    for (const key of ["service.a1.page", "service.gone.card", "box.footer"]) assert.equal(store.listOf(key), null, key);
    store.moveCard("service.c3.card", "service.a1.card");
    assert.deepEqual(store.orderOf("service"), ["c3", "a1", "b2"]);
    assert.equal(store.dirty, true);
    server.services.push({ ...service(), id: "new" });
    assert.deepEqual(await store.save(), []);
    assert.deepEqual(calls, [{ method: "PUT", path: "/api/admin/services/order", body: { ids: ["c3", "a1", "b2", "new"] } }]);
    assert.equal(store.dirty, false);
    // The page was drawn before the save, and still shows the new order.
    assert.deepEqual(store.orderOf("service"), ["c3", "a1", "b2", "new"]);

    // Moved and moved back: nothing to save.
    store.moveCard("service.c3.card", "service.a1.card");
    store.moveCard("service.c3.card", "service.a1.card");
    assert.equal(store.dirty, false);
  });

  it("offers no moving to someone who may only look", async () => {
    level = "view";
    const { store } = await make();
    assert.equal(store.listOf("service.a1.card"), null);
  });

  it("saves only what changed, onto the record as it is by then", async () => {
    const { store } = await make();
    assert.equal(store.dirty, false);
    store.write("service.a1.title", "Interior design");
    assert.equal(store.dirty, true);
    server.services[0]!.visible = false; // changed meanwhile in the admin panel
    assert.deepEqual(await store.save(), []);
    const { body, method, path } = calls[0]!;
    assert.deepEqual([method, path], ["PUT", "/api/admin/services/a1"]);
    assert.equal((body as { titleEn: string }).titleEn, "Interior design");
    assert.equal((body as { visible: boolean }).visible, false);
    assert.ok(!("position" in (body as object)), "read-only fields are not sent");
    assert.equal(store.dirty, false);
  });

  it("typing a text and taking it back leaves nothing to save", async () => {
    const { store } = await make();
    store.write("service.a1.title", "X");
    store.write("service.a1.title", "Design");
    store.write("service.a1.summary", "S");
    store.write("service.a1.summary", "");
    assert.equal(store.dirty, false);
  });

  it("a list with no Russian of its own starts from the one shown, and no line is lost", async () => {
    const { store } = await make(RU);
    store.write("service.a1.features.0", "Один");
    await store.save();
    assert.deepEqual((calls[0]!.body as { featuresRu: string[] }).featuresRu.length, 2);
    assert.equal((calls[0]!.body as { featuresRu: string[] }).featuresRu[0], "Один");
    // Emptying a line isn't removing it: that is done in the admin panel.
    const again = await make();
    again.store.write("service.a1.features.0", "");
    assert.equal(again.store.dirty, false);
  });

  it("a reworded fixed text is saved as its own, and emptied it is the website's again", async () => {
    const { store } = await make();
    store.write("ui.common:open", "Look inside");
    await store.save();
    assert.deepEqual(calls[0], { method: "PATCH", path: "/api/admin/site-look", body: { texts: { en: { "common:open": "Look inside" } } } });

    server.look.texts.en = { "common:open": "Look inside" };
    calls = [];
    const again = await make();
    again.store.write("ui.common:open", "");
    assert.equal(again.store.read("ui.common:open")!.fallback, "Open");
    await again.store.save();
    assert.deepEqual(calls[0]!.body, { texts: { en: { "common:open": null } } });
  });

  it("in an added language the texts go to its translations, and fixed ones to its interface texts", async () => {
    server.ui = { "common:other": "keep" };
    const { store, drafts } = await make(HE);
    store.write("service.a1.title", "עיצוב");
    assert.equal(drafts.get("he", "Design"), "עיצוב");
    assert.equal(store.dirty, false, "the record itself is unchanged");
    store.write("ui.common:open", "פתח");
    await store.save();
    assert.deepEqual(calls, [{ method: "PATCH", path: "/api/admin/languages/he", body: { uiStrings: { "common:other": "keep", "common:open": "פתח" } } }]);
  });

  it("sends only the looks that changed, null for one taken back", async () => {
    server.look.styles = { "box.header": { background: "#000000" }, "service.a1.card": { background: "#111111" } };
    const { store } = await make();
    store.setStyle("box.header", { background: null });
    store.setStyle("service.a1.title", { color: "#ABCDEF", size: 100 });
    await store.save();
    assert.deepEqual(calls[0]!.body, { styles: { "box.header": null, "service.a1.title": { color: "#abcdef" } } });
  });

  it("one refused item doesn't stop the others, and a deleted one isn't brought back", async () => {
    server.services.push({ ...service(), id: "b2" });
    const { store } = await make();
    store.write("service.a1.title", "First");
    store.write("service.b2.title", "Second");
    server.services.pop();
    const problems = await store.save();
    assert.equal(problems.length, 1);
    assert.equal(problems[0]!.key, "service.b2");
    assert.ok(problems[0]!.error instanceof GoneError);
    assert.deepEqual(calls.map((c) => c.path), ["/api/admin/services/a1"]);
    assert.equal(store.dirty, false);
  });

  it("gives the fixed texts and details of the language shown, not of the one the page was opened in", async () => {
    server.look.texts.en = { "common:open": "Open up" };
    server.ui = { "common:open": "פתח" };
    const { store } = await make(RU);
    assert.deepEqual(store.wordingIn(), { reworded: {}, own: {} });
    store.show(HE);
    assert.deepEqual(store.wordingIn(), { reworded: { "common:open": "Open up" }, own: { "common:open": "פתח" } });
    store.show(EN);
    assert.deepEqual(store.wordingIn(), { reworded: { "common:open": "Open up" }, own: {} });
    assert.equal(store.wordingIn().reworded, store.wordingIn().reworded);
  });

  it("a photo is saved by its id, on the record it belongs to", async () => {
    const photo = { id: "p2", src: "/new.jpg", alt: "", width: 1, height: 1 };
    const { store } = await make();
    assert.equal(store.image("team.nobody.photo"), undefined);
    assert.equal(store.image("settings.logo"), null);
    assert.equal(store.canImage("service.a1.title"), false);
    store.setImage("settings.logo", photo);
    assert.deepEqual(store.image("settings.logo"), photo);
    assert.equal(store.dirty, true);
    await store.save();
    const { path, body } = calls[0]!;
    assert.equal(path, "/api/admin/settings");
    assert.equal((body as { logoOnDarkId: string }).logoOnDarkId, "p2");
    assert.ok(!("logoOnDark" in (body as object)));
    level = "view";
    const viewer = await make();
    assert.equal(viewer.store.canImage("settings.logo"), false);
  });

  it("a role that may only look can't write", async () => {
    level = "view";
    const { store } = await make();
    assert.equal(store.read("service.a1.title")!.editable, false);
    assert.equal(store.write("service.a1.title", "X"), false);
    store.setStyle("box.header", { background: "#000000" });
    assert.equal(store.dirty, false);
  });
});
