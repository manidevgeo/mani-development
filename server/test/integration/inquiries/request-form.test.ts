import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FormField } from "../../../src/modules/inquiries/contact-form.js";
import { DEFAULT_REQUEST_FIELDS, DEFAULT_REQUEST_SETTINGS } from "../../../src/modules/inquiries/request-form.js";
import { ALLOWED_ORIGIN, buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn, testClock } from "../../helpers/auth.js";
import { api } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";
import { seedService } from "../../helpers/fixtures.js";

/** The editable request form (Admin › Inquiries › Request form) and call requests sent through it. */

const clock = testClock(new Date("2026-12-15T09:00:00Z"));
const { app, db, settle, close } = buildTestApp({ clock });
const prisma = db.prisma;
afterAll(close);
afterEach(settle);

let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(prisma);
  cookie = await signIn(app);
});

const custom = (overrides: Partial<FormField> & Pick<FormField, "key" | "type" | "labelKa">): FormField => ({
  labelEn: null,
  labelRu: null,
  placeholderKa: "",
  placeholderEn: null,
  placeholderRu: null,
  helpKa: "",
  helpEn: null,
  helpRu: null,
  required: false,
  visible: true,
  width: "full",
  options: [],
  ...overrides,
});
const builtIn = (key: string, changes: Partial<FormField> = {}) => ({ ...DEFAULT_REQUEST_FIELDS.find((f) => f.key === key)!, ...changes });

const email = custom({ key: "visitor_email", type: "email", labelKa: "ელფოსტა", labelEn: "Email" });
const time = custom({
  key: "best_time",
  type: "radio",
  labelKa: "როდის დაგირეკოთ?",
  labelEn: "When should we call?",
  required: true,
  options: [
    { id: "morning", labelKa: "დილით", labelEn: "Morning", labelRu: null },
    { id: "evening", labelKa: "საღამოს", labelEn: "Evening", labelRu: null },
  ],
});

const saveForm = (fields: object[], settings?: object) => api(app, "put", "/api/admin/request-form", cookie, { fields, ...(settings ? { settings } : {}) });
const callRequest = (body: Record<string, unknown> = {}) =>
  request(app)
    .post("/api/public/inquiries/callback")
    .set("Origin", ALLOWED_ORIGIN)
    .send({ name: "Giorgi Arveladze", phone: "+995 568 200 900", service: "Consultation", locale: "en", website: "", ...body });

describe("the request form in the admin panel", () => {
  it("starts with name, phone and service and the default settings, offered as defaults", async () => {
    const res = await api(app, "get", "/api/admin/request-form", cookie);

    expect(res.status).toBe(200);
    expect(res.body.fields.map((f: FormField) => f.key)).toEqual(["name", "phone", "service"]);
    expect(res.body.settings).toEqual(DEFAULT_REQUEST_SETTINGS);
    expect(res.body.defaults).toEqual({ fields: res.body.fields, settings: res.body.settings });
  });

  it("saves added fields in order, and logs pausing", async () => {
    const res = await saveForm([builtIn("name"), time, builtIn("phone"), builtIn("service"), email], { accepting: false });

    expect(res.status).toBe(200);
    expect(res.body.fields.map((f: FormField) => f.key)).toEqual(["name", "best_time", "phone", "service", "visitor_email"]);
    expect(await prisma.activityLog.findFirst({ where: { message: "Request form paused" } })).not.toBeNull();
  });

  it.each([
    ["the phone is hidden", [builtIn("name"), builtIn("phone", { visible: false }), builtIn("service")], "fields.1.required"],
    ["the name is optional", [builtIn("name", { required: false }), builtIn("phone"), builtIn("service")], "fields.0.required"],
    ["the service is missing", [builtIn("name"), builtIn("phone")], "fields"],
    ["a choice field has no choices", [...DEFAULT_REQUEST_FIELDS, { ...time, options: [] }], "fields.3.options"],
    ["the service is made free text", [builtIn("name"), builtIn("phone"), builtIn("service", { type: "text" })], "fields.2.type"],
  ])("refuses the form when %s", async (_case, fields, path) => {
    const res = await saveForm(fields);

    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors[path]).toBeDefined();
    expect(await prisma.requestForm.count()).toBe(0);
  });

  it("never stores choices for the service: they are the website's services", async () => {
    const res = await saveForm([builtIn("name"), builtIn("phone"), builtIn("service", { options: [{ id: "x", labelKa: "x", labelEn: null, labelRu: null }] })]);
    expect(res.body.fields[2].options).toEqual([]);
  });

  it("is only for people who may edit inquiries", async () => {
    expect((await request(app).get("/api/admin/request-form")).status).toBe(401);
  });
});

describe("the request form on the website", () => {
  it("lists the visible fields and the wording in the visitor's language", async () => {
    await saveForm([...DEFAULT_REQUEST_FIELDS.slice(0, 2), builtIn("service", { visible: false }), time], { titleEn: "Call me back", titleKa: "დამირეკეთ" });

    const en = await request(app).get("/api/public/request-form?locale=en");
    const ru = await request(app).get("/api/public/request-form?locale=ru");

    expect(en.body.fields.map((f: { key: string }) => f.key)).toEqual(["name", "phone", "best_time"]);
    expect(en.body.fields[2]).toMatchObject({ label: "When should we call?", options: [{ id: "morning", label: "Morning" }, { id: "evening", label: "Evening" }] });
    expect(en.body.settings).toMatchObject({ accepting: true, title: "Call me back", submit: "" });
    // No Russian title: the website's own Russian wording, not the Georgian override.
    expect(ru.body.settings.title).toBe("");
  });
});

describe("sending a call request through the edited form", () => {
  beforeEach(() => seedService(prisma));

  it("keeps the answers to the admin's own fields as the visitor saw them", async () => {
    await saveForm([...DEFAULT_REQUEST_FIELDS, time, email]);

    const res = await callRequest({ answers: { best_time: "evening", visitor_email: "giorgi@example.com" } });

    expect(res.status).toBe(201);
    const stored = await prisma.inquiry.findFirstOrThrow();
    expect(stored).toMatchObject({ subject: "Consultation", email: "" });
    expect(stored.answers).toEqual([
      { key: "best_time", type: "radio", label: "When should we call?", value: "Evening" },
      { key: "visitor_email", type: "email", label: "Email", value: "giorgi@example.com" },
    ]);
  });

  it("names every missing or wrong answer by its field key, and stores nothing", async () => {
    await saveForm([builtIn("name"), builtIn("phone"), builtIn("service", { required: true }), time, email]);

    const res = await callRequest({ name: "", service: "", answers: { visitor_email: "not-an-email" } });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details.fieldErrors).sort()).toEqual(["best_time", "name", "service", "visitor_email"]);
    expect(await prisma.inquiry.count()).toBe(0);
  });

  it("ignores the service when the form hides it", async () => {
    await saveForm([builtIn("name"), builtIn("phone"), builtIn("service", { visible: false })]);
    expect((await callRequest({ service: "Consultation" })).status).toBe(201);
    expect((await prisma.inquiry.findFirstOrThrow()).subject).toBe("Callback request");
  });

  it("doesn't ask for the service while the website has none to choose", async () => {
    await prisma.service.updateMany({ data: { visible: false } });
    await saveForm([builtIn("name"), builtIn("phone"), builtIn("service", { required: true })]);

    expect((await callRequest({ service: "" })).status).toBe(201);
    expect((await prisma.inquiry.findFirstOrThrow()).subject).toBe("Callback request");
  });

  it("refuses requests while paused", async () => {
    await saveForm(DEFAULT_REQUEST_FIELDS, { accepting: false });
    const res = await callRequest();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("FORM_CLOSED");
  });
});
