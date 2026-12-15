import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFakeMailer, type EmailMessage, type Mailer } from "../../../src/integrations/mailer.js";
import { createEmailOutbox } from "../../../src/jobs/email-outbox.js";
import { createLogger } from "../../../src/lib/logger.js";
import { ALLOWED_ORIGIN, buildTestApp } from "../../helpers/app.js";
import { minutes, testClock } from "../../helpers/auth.js";
import { resetDb } from "../../helpers/db.js";

/** Phase 9: inquiry emails go through a database queue and are retried until delivered. */

const clock = testClock(new Date("2026-11-21T09:00:00Z"));
const { app, db, config, close } = buildTestApp({ clock });
const prisma = db.prisma;
const logger = createLogger("silent");
afterAll(close);
beforeEach(async () => {
  await resetDb();
  queuedFor.clear();
});

/**
 * A message through the contact form, with the company notification and the visitor's
 * acknowledgement queued for it. The contact form itself no longer emails anyone (only call
 * requests do), so the queue rows are written here: these tests are about sending them.
 */
const queuedFor = new Set<string>();
async function submit(overrides: Record<string, unknown> = {}) {
  const res = await request(app)
    .post("/api/public/inquiries")
    .set("Origin", ALLOWED_ORIGIN)
    .send({
      name: "Natia Gogoladze",
      email: "natia@example.com",
      phone: "",
      subject: "Family house in Tskneti",
      message: "We own a 900 m² plot and would like a two-storey house.",
      ...overrides,
    });
  const fresh = (await prisma.inquiry.findMany()).filter((i) => !queuedFor.has(i.id));
  for (const inquiry of fresh) {
    queuedFor.add(inquiry.id);
    const queued = { locale: String(overrides.locale ?? "ka"), payload: { inquiryId: inquiry.id }, nextAttemptAt: clock.now() };
    await prisma.emailMessage.createMany({
      data: [
        { ...queued, recipient: "info@manidevelopment.ge", template: "inquiry-notification" },
        { ...queued, recipient: inquiry.email, template: "inquiry-acknowledgement" },
      ],
    });
  }
  return res;
}

const outbox = (mailer: Mailer) => createEmailOutbox({ prisma, mailer, clock, logger, config });
const NOTIFY = { where: { template: "inquiry-notification" } } as const;
const companyMail = (mailer: { sent: EmailMessage[] }) => mailer.sent.filter((m) => m.to === "info@manidevelopment.ge");

const failing: Mailer = {
  async send() {
    throw new Error("SMTP down");
  },
};

describe("email outbox", () => {
  it("sends the company notification with the visitor as Reply-To and a link to the inbox", async () => {
    await submit();
    const mailer = createFakeMailer();

    const result = await outbox(mailer).runOnce();

    expect(result).toEqual({ sent: 2, retried: 0, failed: 0 });
    const [email] = companyMail(mailer);
    const inquiry = await prisma.inquiry.findFirstOrThrow();
    expect(email).toMatchObject({
      to: "info@manidevelopment.ge",
      replyTo: "natia@example.com",
      subject: "New inquiry: Family house in Tskneti",
    });
    expect(email!.text).toContain("Natia Gogoladze");
    expect(email!.text).toContain("900 m²");
    expect(email!.text).toContain(`${config.publicSiteUrl}/admin/inquiries?id=${inquiry.id}`);
    expect(await prisma.emailMessage.findFirstOrThrow(NOTIFY)).toMatchObject({ status: "sent", attempts: 1 });
    expect((await outbox(mailer).runOnce()).sent).toBe(0);
  });

  it("retries with growing delays and gives up after 5 attempts", async () => {
    await submit();
    const delays: number[] = [];

    for (let attempt = 1; attempt <= 5; attempt++) {
      const result = await outbox(failing).runOnce();
      const row = await prisma.emailMessage.findFirstOrThrow(NOTIFY);
      expect(row.attempts).toBe(attempt);
      // The company notification and the visitor's acknowledgement fail together.
      if (attempt < 5) {
        expect(result).toEqual({ sent: 0, retried: 2, failed: 0 });
        expect(row.status).toBe("pending");
        expect(row.lastError).toBe("SMTP down");
        delays.push(row.nextAttemptAt.getTime() - clock.now().getTime());
        // Not due yet: nothing happens.
        expect((await outbox(failing).runOnce()).retried).toBe(0);
        clock.advance(row.nextAttemptAt.getTime() - clock.now().getTime());
      } else {
        expect(result).toEqual({ sent: 0, retried: 0, failed: 2 });
        expect(row.status).toBe("failed");
      }
    }
    expect(delays).toEqual([minutes(1), minutes(5), minutes(30), minutes(120)]);
  });

  it("delivers queued mail once the transport works again", async () => {
    await submit();
    await outbox(failing).runOnce();
    clock.advance(minutes(1));
    const mailer = createFakeMailer();

    expect((await outbox(mailer).runOnce()).sent).toBe(2);
    expect(mailer.sent.map((m) => m.to).sort()).toEqual(["info@manidevelopment.ge", "natia@example.com"]);
  });

  it("never sends a message twice when two workers run at once", async () => {
    for (let i = 0; i < 6; i++) await submit({ subject: `Inquiry number ${i}` });
    const mailer = createFakeMailer();

    await Promise.all([outbox(mailer).runOnce(), outbox(mailer).runOnce(), outbox(mailer).runOnce()]);

    expect(companyMail(mailer).map((m) => m.subject).sort()).toEqual([0, 1, 2, 3, 4, 5].map((i) => `New inquiry: Inquiry number ${i}`));
  });

  it("keeps line breaks out of the subject even if the visitor typed some", async () => {
    await submit({ subject: "Hello\r\nBcc: victim@example.com" });
    const mailer = createFakeMailer();

    await outbox(mailer).runOnce();

    expect(companyMail(mailer)[0]!.subject).toBe("New inquiry: Hello Bcc: victim@example.com");
  });

  it("thanks the visitor in their language, with replies going to the company, without repeating what they typed", async () => {
    await submit({ locale: "en", name: "Click http://spam.example", subject: "Visit http://spam.example now" });
    const mailer = createFakeMailer();

    await outbox(mailer).runOnce();

    const ack = mailer.sent.find((m) => m.to === "natia@example.com");
    expect(ack).toMatchObject({ replyTo: "info@manidevelopment.ge", subject: expect.stringMatching(/^We received your message — /) });
    expect(ack!.text).toContain("Thank you for getting in touch");
    for (const version of [ack!.text, ack!.html!]) {
      expect(version).not.toContain("spam.example");
      expect(version).not.toContain("900 m²");
    }
    // The company's details from Admin › Settings, in English, and the logo inside the email.
    expect(ack!.html).toContain('lang="en"');
    expect(ack!.html).toContain("tel:+995");
    expect(ack!.html).toContain("/projects");
    expect(ack!.images).toEqual([expect.objectContaining({ cid: "logo@manidevelopment.ge", contentType: "image/png" })]);
    expect(ack!.images![0]!.content.subarray(1, 4).toString()).toBe("PNG");
  });

  it("escapes what the visitor typed in the company's designed email", async () => {
    await submit({ name: "Eve <b>Bold</b>", subject: "Hi <script>alert(1)</script>", message: 'A long message with <img src=x onerror="alert(1)"> inside it.\nSecond line' });
    const mailer = createFakeMailer();

    await outbox(mailer).runOnce();

    const html = companyMail(mailer)[0]!.html!;
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>Bold</b>");
    expect(html).toContain("Hi &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; inside it.<br>Second line");
    expect(html).toContain('href="mailto:natia@example.com?subject=Re%3A%20Hi%20%3Cscript%3Ealert(1)%3C%2Fscript%3E"');
  });

  it("writes the acknowledgement in Georgian by default and in Russian when asked", async () => {
    await submit({ email: "ka@example.com" });
    await submit({ email: "ru@example.com", locale: "ru" });
    const mailer = createFakeMailer();

    await outbox(mailer).runOnce();

    expect(mailer.sent.find((m) => m.to === "ka@example.com")!.subject).toMatch(/^მივიღეთ თქვენი შეტყობინება/);
    expect(mailer.sent.find((m) => m.to === "ru@example.com")!.subject).toMatch(/^Мы получили ваше сообщение/);
  });
});
