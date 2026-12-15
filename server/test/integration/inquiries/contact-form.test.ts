import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_FIELDS, DEFAULT_SETTINGS, DEFAULT_SUBJECT, type FormField } from "../../../src/modules/inquiries/contact-form.js";
import { ALLOWED_ORIGIN, buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn, testClock } from "../../helpers/auth.js";
import { api } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";

/** The editable contact form (Admin › Inquiries › Contact form) and messages sent through it. */

const clock = testClock(new Date("2026-12-04T09:00:00Z"));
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

const builtIn = (key: string, changes: Partial<FormField> = {}) => ({ ...DEFAULT_FIELDS.find((f) => f.key === key)!, ...changes });

const plot = custom({
  key: "plot_size",
  type: "number",
  labelKa: "ნაკვეთის ფართობი",
  labelEn: "Plot size (m²)",
  required: true,
  width: "half",
});
const budget = custom({
  key: "budget",
  type: "radio",
  labelKa: "ბიუჯეტი",
  labelEn: "Budget",
  required: true,
  options: [
    { id: "small", labelKa: "100 000-მდე", labelEn: "Up to 100,000", labelRu: null },
    { id: "large", labelKa: "100 000-ზე მეტი", labelEn: "Over 100,000", labelRu: null },
  ],
});
const rooms = custom({
  key: "rooms",
  type: "checkboxes",
  labelKa: "ოთახები",
  labelEn: "Rooms",
  options: [
    { id: "office", labelKa: "კაბინეტი", labelEn: "Office", labelRu: null },
    { id: "gym", labelKa: "სპორტდარბაზი", labelEn: "Gym", labelRu: null },
  ],
});
const consent = custom({ key: "consent", type: "checkbox", labelKa: "ვეთანხმები", labelEn: "I agree to be called", required: true });
const heading = custom({ key: "about_plot", type: "section", labelKa: "ნაკვეთი", labelEn: "About the plot", required: true, width: "half" });

const saveForm = (fields: object[], settings?: object) => api(app, "put", "/api/admin/contact-form", cookie, { fields, ...(settings ? { settings } : {}) });

const message = (overrides: Record<string, unknown> = {}) =>
  request(app)
    .post("/api/public/inquiries")
    .set("Origin", ALLOWED_ORIGIN)
    .send({
      name: "Natia Gogoladze",
      email: "natia@example.com",
      subject: "Family house",
      message: "We own a 900 m² plot and would like a two-storey house.",
      locale: "en",
      ...overrides,
    });

describe("the contact form in the admin panel", () => {
  it("starts with the original five fields and default settings, and offers both as defaults", async () => {
    const res = await api(app, "get", "/api/admin/contact-form", cookie);

    expect(res.status).toBe(200);
    expect(res.body.fields.map((f: FormField) => f.key)).toEqual(["name", "email", "phone", "subject", "message"]);
    expect(res.body.settings).toMatchObject({ accepting: true, autoReply: true, submitKa: null });
    expect(res.body.settings).not.toHaveProperty("notifyEmails");
    expect(res.body.updatedAt).toBeNull();
    expect(res.body.defaults).toEqual({ fields: res.body.fields, settings: res.body.settings });
    expect(res.body.siteEmail).toBe((await prisma.siteSettings.findUniqueOrThrow({ where: { id: 1 } })).email);
  });

  it("saves added fields and sections in order; a section is never required and always full width", async () => {
    const res = await saveForm([...DEFAULT_FIELDS, heading, plot, budget]);

    expect(res.status).toBe(200);
    expect(res.body.fields.map((f: FormField) => f.key)).toEqual(["name", "email", "phone", "subject", "message", "about_plot", "plot_size", "budget"]);
    expect(res.body.fields[5]).toMatchObject({ type: "section", required: false, width: "full" });
    expect(res.body.updatedAt).not.toBeNull();
    expect(await prisma.activityLog.findFirst({ where: { message: "Contact form updated" } })).not.toBeNull();
  });

  it.each([
    ["a built-in field is deleted", () => DEFAULT_FIELDS.filter((f) => f.key !== "phone"), "fields", "missing_phone"],
    ["the email is hidden", () => [builtIn("name"), builtIn("email", { visible: false }), ...DEFAULT_FIELDS.slice(2)], "fields.1.required", "always_required"],
    ["the name is made optional", () => [builtIn("name", { required: false }), ...DEFAULT_FIELDS.slice(1)], "fields.0.required", "always_required"],
    ["two fields share a key", () => [...DEFAULT_FIELDS, plot, plot], "fields.6.key", "duplicate_key"],
    ["a choice field has no choices", () => [...DEFAULT_FIELDS, { ...budget, options: [] }], "fields.5.options", "options_required"],
    ["an own field asks for an email", () => [...DEFAULT_FIELDS, custom({ key: "other_email", type: "email", labelKa: "ელფოსტა" })], "fields.5.type", "type_not_allowed"],
    ["the message becomes a dropdown", () => [...DEFAULT_FIELDS.slice(0, 4), builtIn("message", { type: "select" })], "fields.4.type", "type_not_allowed"],
  ])("refuses the form when %s", async (_case, fields, path, code) => {
    const res = await saveForm(fields());

    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors[path]).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
    expect(await prisma.contactForm.count()).toBe(0);
  });

  it("is only for people who may edit inquiries", async () => {
    const res = await request(app).put("/api/admin/contact-form").set("Origin", ALLOWED_ORIGIN).send({ fields: DEFAULT_FIELDS });
    expect(res.status).toBe(401);
  });
});

describe("the contact form on the website", () => {
  it("lists the visible fields in the visitor's language, falling back to Georgian", async () => {
    await saveForm([...DEFAULT_FIELDS.slice(0, 2), builtIn("phone", { visible: false }), ...DEFAULT_FIELDS.slice(3), budget]);

    const en = await request(app).get("/api/public/contact-form?locale=en");
    const ru = await request(app).get("/api/public/contact-form?locale=ru");

    expect(en.status).toBe(200);
    expect(en.body.fields.map((f: { key: string }) => f.key)).toEqual(["name", "email", "subject", "message", "budget"]);
    expect(en.body.fields.at(-1)).toEqual({
      key: "budget",
      type: "radio",
      label: "Budget",
      placeholder: "",
      help: "",
      required: true,
      width: "full",
      options: [
        { id: "small", label: "Up to 100,000" },
        { id: "large", label: "Over 100,000" },
      ],
    });
    // No Russian given: English is the next choice, then Georgian.
    expect(ru.body.fields.at(-1).label).toBe("Budget");
    expect(ru.body.fields[0].label).toBe("Имя и фамилия");
  });
});

describe("sending a message through the edited form", () => {
  beforeEach(async () => {
    await saveForm([...DEFAULT_FIELDS, heading, plot, budget, rooms, consent]);
  });

  it("keeps the answers to the admin's own fields as the visitor saw them, in the form's order", async () => {
    const res = await message({ answers: { consent: true, budget: "large", plot_size: "900", rooms: ["gym", "office"], unknown_field: "ignored" } });

    expect(res.status).toBe(201);
    const inquiry = await prisma.inquiry.findFirstOrThrow();
    expect(inquiry.answers).toEqual([
      { key: "plot_size", type: "number", label: "Plot size (m²)", value: "900" },
      { key: "budget", type: "radio", label: "Budget", value: "Over 100,000" },
      { key: "rooms", type: "checkboxes", label: "Rooms", value: ["Gym", "Office"] },
      { key: "consent", type: "checkbox", label: "I agree to be called", value: "Yes" },
    ]);

    const detail = await api(app, "get", `/api/admin/inquiries/${inquiry.id}`, cookie);
    expect(detail.body.answers).toHaveLength(4);
  });

  it("stores Georgian answers for a Georgian visitor", async () => {
    await message({ locale: "ka", answers: { consent: true, budget: "small", plot_size: "900" } });

    const { answers } = await prisma.inquiry.findFirstOrThrow();
    expect(answers).toContainEqual({ key: "budget", type: "radio", label: "ბიუჯეტი", value: "100 000-მდე" });
    expect(answers).toContainEqual({ key: "consent", type: "checkbox", label: "ვეთანხმები", value: "კი" });
  });

  it("names every missing or wrong answer by its field key, and stores nothing", async () => {
    const res = await message({ answers: { plot_size: "big", budget: "huge", rooms: ["sauna"] } });

    expect(res.status).toBe(400);
    const errors = res.body.error.details.fieldErrors;
    expect(errors.plot_size).toEqual([{ code: "invalid_number" }]);
    expect(errors.budget).toEqual([{ code: "invalid_option" }]);
    expect(errors.rooms).toEqual([{ code: "invalid_option" }]);
    expect(errors.consent).toEqual([{ code: "required" }]);
    expect(await prisma.inquiry.count()).toBe(0);
  });
});

describe("built-in fields the admin changed", () => {
  it("accepts a message without subject or message when both are hidden, and gives it a standard subject", async () => {
    await saveForm([...DEFAULT_FIELDS.slice(0, 3), builtIn("subject", { visible: false }), builtIn("message", { visible: false })]);

    const res = await message({ subject: "", message: "", phone: "+995 555 21 44 10" });

    expect(res.status).toBe(201);
    expect(await prisma.inquiry.findFirstOrThrow()).toMatchObject({ subject: DEFAULT_SUBJECT, message: "", phone: "+995 555 21 44 10" });
  });

  it("ignores what is sent for a hidden field", async () => {
    await saveForm([...DEFAULT_FIELDS.slice(0, 2), builtIn("phone", { visible: false }), ...DEFAULT_FIELDS.slice(3)]);

    await message({ phone: "+995 555 21 44 10" });

    expect((await prisma.inquiry.findFirstOrThrow()).phone).toBeNull();
  });

  it("requires the phone when the admin makes it required, and allows a short optional message", async () => {
    await saveForm([...DEFAULT_FIELDS.slice(0, 2), builtIn("phone", { required: true }), builtIn("subject"), builtIn("message", { required: false })]);

    const missing = await message({ phone: "" });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.fieldErrors.phone).toEqual([{ code: "required" }]);

    expect((await message({ phone: "+995 555 21 44 10", message: "Call me." })).status).toBe(201);
  });

  it("still asks for 20 characters when the message is required (the default form)", async () => {
    const res = await message({ message: "Too short" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors.message).toEqual([{ code: "too_small", minimum: 20 }]);
  });
});

describe("the company email", () => {
  it("lists the answers to the admin's own fields under More details", async () => {
    await saveForm([...DEFAULT_FIELDS, plot, budget]);
    await message({ answers: { plot_size: "900", budget: "large" } });
    const { inquiryNotification } = await import("../../../src/modules/inquiries/emails.js");
    const inquiry = await prisma.inquiry.findFirstOrThrow();

    const email = inquiryNotification(inquiry, "info@manidevelopment.ge", "https://manidevelopment.ge");

    expect(email.html).toContain("More details");
    expect(email.html).toContain("Plot size (m²)");
    expect(email.text).toContain("Budget: Over 100,000");
  });
});

describe("the form's settings", () => {
  it("keeps the settings when a save sends only the fields", async () => {
    await saveForm(DEFAULT_FIELDS, { autoReply: false });
    const res = await saveForm([...DEFAULT_FIELDS, plot]);

    expect(res.body.settings.autoReply).toBe(false);
    expect(res.body.fields).toHaveLength(6);
  });

  it("emails no one about a contact page message, the visitor included", async () => {
    await api(app, "put", "/api/admin/email-notifications", cookie, { recipients: [{ email: "sales@example.com", events: ["call_request", "review_submitted"] }] });

    expect((await message()).status).toBe(201);
    expect(await prisma.inquiry.count()).toBe(1);
    expect(await prisma.emailMessage.count()).toBe(0);
  });

  it("still reads settings saved with the old recipient keys, ignoring them", async () => {
    await prisma.contactForm.create({
      data: { id: 1, fields: DEFAULT_FIELDS, settings: { accepting: false, notifyEmails: ["sales@example.com"], notifyFields: {} } },
    });
    const res = await api(app, "get", "/api/admin/contact-form", cookie);

    expect(res.body.settings.accepting).toBe(false);
    expect(res.body.settings).not.toHaveProperty("notifyEmails");
  });

  it("can still leave details out of a call-request email queued with a field list", async () => {
    const { inquiryNotification } = await import("../../../src/modules/inquiries/emails.js");
    const inquiry = { id: "x", name: "Giorgi Arveladze", email: "", phone: "+995 568 200 900", subject: "Consultation", message: "", createdAt: new Date("2026-12-09T10:00:00Z") };

    const limited = inquiryNotification(inquiry, "sales@example.com", "https://manidevelopment.ge", { fields: ["name", "phone"] });
    expect(limited.subject).toBe("New call request — Giorgi Arveladze");
    expect(limited.text).not.toContain("Consultation");
    expect(limited.html).not.toContain("Consultation");

    const serviceOnly = inquiryNotification(inquiry, "sales@example.com", "https://manidevelopment.ge", { fields: ["subject"] });
    expect(serviceOnly.subject).toBe("Call request: Consultation");
    for (const hidden of ["Giorgi", "568 200 900"]) {
      expect(serviceOnly.text).not.toContain(hidden);
      expect(serviceOnly.html).not.toContain(hidden);
    }
  });

  it("refuses messages while paused, and logs pausing and reopening", async () => {
    await saveForm(DEFAULT_FIELDS, { accepting: false, closedEn: "Back on 6 January." });

    const res = await message();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("FORM_CLOSED");
    expect(await prisma.inquiry.count()).toBe(0);
    expect(await prisma.activityLog.findFirst({ where: { message: "Contact form paused" } })).not.toBeNull();

    await saveForm(DEFAULT_FIELDS, { accepting: true });
    expect((await message()).status).toBe(201);
    expect(await prisma.activityLog.findFirst({ where: { message: "Contact form reopened" } })).not.toBeNull();
  });

  it.each([
    ["recipients are sent (they moved to Email notifications)", { notifyEmails: ["sales@example.com"] }, "settings.notifyEmails"],
    ["the button text is too long", { submitEn: "x".repeat(41) }, "settings.submitEn"],
    ["an unknown setting is sent", { colour: "red" }, "settings.colour"],
  ])("refuses the settings when %s", async (_case, settings, path) => {
    const res = await saveForm(DEFAULT_FIELDS, settings);

    expect(res.status).toBe(400);
    expect(res.body.error.details.fieldErrors[path]).toBeDefined();
    expect(await prisma.contactForm.count()).toBe(0);
  });

  it("gives the website the wording in exactly the visitor's language", async () => {
    await saveForm(DEFAULT_FIELDS, { ...DEFAULT_SETTINGS, accepting: false, closedKa: "დახურულია", submitKa: "გაგზავნა", submitEn: "Send it" });

    const en = await request(app).get("/api/public/contact-form?locale=en");
    const ru = await request(app).get("/api/public/contact-form?locale=ru");

    expect(en.body.settings).toEqual({ accepting: false, closedMessage: "", submit: "Send it", note: "", successTitle: "", successBody: "" });
    // No Russian wording: the website's own Russian, not the Georgian override.
    expect(ru.body.settings.submit).toBe("");
  });
});
