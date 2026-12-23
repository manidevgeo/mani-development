import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { AREAS } from "../../../src/modules/access/permissions.js";
import { createEmailOutbox } from "../../../src/jobs/email-outbox.js";
import { ALLOWED_ORIGIN, buildTestApp, testConfig } from "../../helpers/app.js";
import { ADMIN_EMAIL, createTestAdmin, post, sessionCookieFrom, signIn, testClock } from "../../helpers/auth.js";
import { api } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";
import { createLogger } from "../../../src/lib/logger.js";

/** Admin › Email notifications: who is emailed about call requests, reviews and admin accounts. */

const clock = testClock(new Date("2026-12-15T09:00:00Z"));
const { app, db, mailer, settle, close } = buildTestApp({ clock });
const prisma = db.prisma;
afterAll(close);
afterEach(settle);

let cookie: string;
let companyEmail: string;
beforeEach(async () => {
  await resetDb();
  mailer.sent.length = 0;
  await createTestAdmin(prisma);
  cookie = await signIn(app);
  companyEmail = (await prisma.siteSettings.findUniqueOrThrow({ where: { id: 1 } })).email;
});

const save = (body: object, as = cookie) => api(app, "put", "/api/admin/email-notifications", as, body);
const queued = (template: string) => prisma.emailMessage.findMany({ where: { template }, orderBy: { recipient: "asc" } });
const callRequest = () =>
  request(app)
    .post("/api/public/inquiries/callback")
    .set("Origin", ALLOWED_ORIGIN)
    .send({ name: "Giorgi Arveladze", phone: "+995 568 200 900", service: "Consultation", locale: "en", website: "" });
const review = () =>
  request(app)
    .post("/api/public/reviews")
    .set("Origin", ALLOWED_ORIGIN)
    .send({ fullName: "Nino Beridze", text: "They built our house on time and kept us informed every week.", rating: 5, locale: "en" });

describe("the settings", () => {
  it("start with the company inbox getting call requests and nobody else", async () => {
    const res = await api(app, "get", "/api/admin/email-notifications", cookie);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ companyEvents: ["call_request"], recipients: [], companyEmail, maxRecipients: 10, canEditSecurity: true });
  });

  it("saves recipients in lower case, with their events in a fixed order", async () => {
    const res = await save({
      companyEvents: [],
      recipients: [{ email: " Sales@Example.com ", label: "Sales", events: ["review_submitted", "call_request", "call_request"] }],
    });

    expect(res.status).toBe(200);
    expect(res.body.recipients).toEqual([{ email: "sales@example.com", label: "Sales", events: ["call_request", "review_submitted"], services: [], paused: false }]);
    expect(await prisma.activityLog.findFirst({ where: { message: "Email notifications updated" } })).not.toBeNull();
  });

  it.each([
    ["an address is wrong", { recipients: [{ email: "nope" }] }, "recipients.0.email"],
    ["an address is twice on the list", { recipients: [{ email: "a@x.ge" }, { email: "A@x.ge" }] }, "recipients.1.email"],
    ["an event is unknown", { recipients: [{ email: "a@x.ge", events: ["everything"] }] }, "recipients.0.events.0"],
    ["there are too many recipients", { recipients: Array.from({ length: 11 }, (_, i) => ({ email: `r${i}@x.ge` })) }, "recipients"],
  ])("are refused when %s", async (_case, body, path) => {
    const res = await save(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors[path]).toBeDefined();
    expect(await prisma.emailRouting.count()).toBe(0);
  });
});

describe("call requests", () => {
  it("go to every chosen address once, and to the company inbox only when it is chosen", async () => {
    await save({
      companyEvents: [],
      recipients: [
        { email: "sales@example.com", events: ["call_request"] },
        { email: "boss@example.com", events: ["call_request", "review_submitted"] },
        { email: "paused@example.com", events: ["call_request"], paused: true },
        { email: "reviews@example.com", events: ["review_submitted"] },
      ],
    });

    expect((await callRequest()).status).toBe(201);
    expect((await queued("inquiry-notification")).map((m) => m.recipient)).toEqual(["boss@example.com", "sales@example.com"]);
  });

  it("lead to the admin panel only in the company inbox: added addresses get the call button alone", async () => {
    await save({
      companyEvents: ["call_request", "review_submitted"],
      recipients: [{ email: "sales@example.com", events: ["call_request", "review_submitted"] }],
    });
    await callRequest();
    await review();
    await createEmailOutbox({ prisma, mailer, clock, logger: createLogger("silent"), config: testConfig() }).runOnce();

    const to = (email: string) => mailer.sent.filter((m) => m.to === email).map((m) => ({ html: m.html!, text: m.text }));
    expect(to(companyEmail)).toHaveLength(2);
    expect(to("sales@example.com")).toHaveLength(2);
    for (const m of to(companyEmail)) for (const body of [m.html, m.text]) expect(body).toContain("/admin/");
    for (const m of to("sales@example.com")) {
      for (const body of [m.html, m.text]) {
        expect(body).not.toContain("/admin");
        expect(body).not.toMatch(/admin panel|Admin ›/i);
      }
    }
    // The call button and the number are in both.
    for (const email of [companyEmail, "sales@example.com"]) expect(to(email).some((m) => m.html.includes('href="tel:+995568200900"'))).toBe(true);
  });

  it("still reach the company inbox when nobody is chosen to get them", async () => {
    await save({ companyEvents: [], recipients: [{ email: "reviews@example.com", events: ["review_submitted"] }] });

    await callRequest();
    expect((await queued("inquiry-notification")).map((m) => m.recipient)).toEqual([companyEmail]);
  });

  it("go only to the addresses chosen for the service asked about", async () => {
    const make = (slug: string, title: string, position: number) =>
      prisma.service.create({ data: { slug, titleKa: title, titleEn: title, summaryKa: "s", descriptionKa: "d", position } });
    const [design, build] = [await make("design-x", "Design X", 900), await make("build-x", "Build X", 901)];
    await save({
      companyEvents: [],
      recipients: [
        { email: "design@example.com", events: ["call_request"], services: [design.id] },
        { email: "build@example.com", events: ["call_request"], services: [build.id] },
        { email: "all@example.com", events: ["call_request"] },
      ],
    });
    const ask = (body: object) =>
      request(app)
        .post("/api/public/inquiries/callback")
        .set("Origin", ALLOWED_ORIGIN)
        .send({ name: "Giorgi Arveladze", phone: "+995 568 200 900", locale: "en", website: "", ...body });
    const sentTo = async () => {
      const list = (await queued("inquiry-notification")).map((m) => m.recipient);
      await prisma.emailMessage.deleteMany({});
      return list;
    };

    expect((await ask({ service: "Design X", serviceSlug: "design-x" })).status).toBe(201);
    expect(await sentTo()).toEqual(["all@example.com", "design@example.com"]);
    // Older pages send the title only.
    await ask({ service: "Build X" });
    expect(await sentTo()).toEqual(["all@example.com", "build@example.com"]);
    await ask({ service: "" });
    expect(await sentTo()).toEqual(["all@example.com"]);
  });

  it("reach the company inbox when no address is chosen for the service", async () => {
    const other = await prisma.service.create({ data: { slug: "other-x", titleKa: "Other X", summaryKa: "s", descriptionKa: "d", position: 902 } });
    const only = await prisma.service.create({ data: { slug: "only-x", titleKa: "Only X", summaryKa: "s", descriptionKa: "d", position: 903 } });
    await save({ companyEvents: [], recipients: [{ email: "only@example.com", events: ["call_request"], services: [only.id] }] });

    await request(app)
      .post("/api/public/inquiries/callback")
      .set("Origin", ALLOWED_ORIGIN)
      .send({ name: "Giorgi Arveladze", phone: "+995 568 200 900", service: "Other X", serviceSlug: other.slug, locale: "en", website: "" });
    expect((await queued("inquiry-notification")).map((m) => m.recipient)).toEqual([companyEmail]);
  });
});

describe("new reviews", () => {
  it("are emailed to nobody by default", async () => {
    expect((await review()).status).toBe(201);
    expect(await prisma.emailMessage.count()).toBe(0);
  });

  it("are emailed to the addresses that chose them, with the review", async () => {
    await save({ recipients: [{ email: "reviews@example.com", events: ["review_submitted"] }] });
    await review();

    const [message] = await queued("review-notification");
    expect(message!.recipient).toBe("reviews@example.com");

    const outbox = createEmailOutbox({ prisma, mailer, clock, logger: createLogger("silent"), config: testConfig() });
    await outbox.runOnce();
    const sent = mailer.sent.find((m) => m.to === "reviews@example.com")!;
    expect(sent.subject).toBe("New review (5/5) — Nino Beridze");
    expect(sent.text).toContain("They built our house on time");
  });
});

describe("admin account alerts", () => {
  it("tell the chosen address that a reset was asked for, without the link", async () => {
    await save({ recipients: [{ email: "security@example.com", events: ["password_reset"] }] });

    await post(app, "/api/auth/password-reset/request", { email: ADMIN_EMAIL });
    await settle();

    const [alert] = await queued("account-alert");
    expect(alert).toMatchObject({ recipient: "security@example.com", payload: { kind: "password_reset", account: ADMIN_EMAIL } });

    const outbox = createEmailOutbox({ prisma, mailer, clock, logger: createLogger("silent"), config: testConfig() });
    await outbox.runOnce();
    const copy = mailer.sent.find((m) => m.to === "security@example.com")!;
    const original = mailer.sent.find((m) => m.to === ADMIN_EMAIL)!;
    const token = /#token=([\w-]+)/.exec(original.text)![1]!;
    expect(copy.subject).toBe(`Password reset requested: ${ADMIN_EMAIL}`);
    expect(copy.text).not.toContain(token);
    expect(copy.html).not.toContain(token);
    expect(copy.text).not.toContain("reset-password");
  });

  it("are not sent for an email that has no account, nor to the account's own address", async () => {
    await save({ recipients: [{ email: ADMIN_EMAIL, events: ["password_reset"] }, { email: "security@example.com", events: ["password_reset"] }] });

    await post(app, "/api/auth/password-reset/request", { email: "nobody@example.com" });
    await post(app, "/api/auth/password-reset/request", { email: ADMIN_EMAIL });
    await settle();

    expect((await queued("account-alert")).map((m) => m.recipient)).toEqual(["security@example.com"]);
  });

  it("tell the chosen address about invitations, without the link", async () => {
    await save({ recipients: [{ email: "security@example.com", events: ["admin_invite"] }] });
    const roles = await api(app, "post", "/api/admin/access/roles", cookie, {
      name: "Editor",
      description: "",
      permissions: Object.fromEntries(AREAS.map((a) => [a, "none"])),
    });

    const invited = await api(app, "post", "/api/admin/access/invites", cookie, { email: "nino@example.com", roleId: roles.body.id });
    await settle();

    const [alert] = await queued("account-alert");
    expect(alert!.payload).toMatchObject({ kind: "admin_invite", account: "nino@example.com", roleName: "Editor" });
    expect(JSON.stringify(alert!.payload)).not.toContain(new URL(invited.body.link).hash.slice(7));
  });

  it("can be routed by Owners only", async () => {
    const role = await api(app, "post", "/api/admin/access/roles", cookie, {
      name: "Office",
      description: "",
      permissions: { ...Object.fromEntries(AREAS.map((a) => [a, "none"])), settings: "edit" },
    });
    const invited = await api(app, "post", "/api/admin/access/invites", cookie, { email: "office@example.com", roleId: role.body.id });
    const token = new URL(invited.body.link).hash.replace("#token=", "");
    const accepted = await post(app, "/api/auth/invite/accept", { token, name: "Office", newPassword: "Mtatsminda-evenings-2026" });
    const office = sessionCookieFrom(accepted)!;

    expect((await api(app, "get", "/api/admin/email-notifications", office)).body.canEditSecurity).toBe(false);
    expect((await save({ recipients: [{ email: "me@example.com", events: ["call_request"] }] }, office)).status).toBe(200);
    const refused = await save({ recipients: [{ email: "me@example.com", events: ["call_request", "password_reset"] }] }, office);
    expect(refused.status).toBe(403);
  });
});

describe("test emails", () => {
  it("go only to a saved address", async () => {
    await save({ recipients: [{ email: "sales@example.com", events: [] }] });

    expect((await api(app, "post", "/api/admin/email-notifications/test", cookie, { email: "Sales@example.com" })).status).toBe(202);
    expect((await api(app, "post", "/api/admin/email-notifications/test", cookie, { email: companyEmail })).status).toBe(202);
    expect((await api(app, "post", "/api/admin/email-notifications/test", cookie, { email: "stranger@example.com" })).status).toBe(400);
    expect((await queued("email-test")).map((m) => m.recipient).sort()).toEqual([companyEmail, "sales@example.com"].sort());
  });
});
