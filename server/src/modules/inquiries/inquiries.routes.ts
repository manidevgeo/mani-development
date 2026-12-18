import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { InquiryStatus, Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { SpamCheck } from "../../integrations/turnstile.js";
import { recordActivity } from "../../lib/activity.js";
import type { Clock } from "../../lib/clock.js";
import { inquiryStatus } from "../../lib/enum-map.js";
import { AppError } from "../../lib/errors.js";
import { parse, toFieldErrors } from "../../lib/validate.js";
import { LOCALES } from "../media/media.serialize.js";
import { recipientsFor } from "../notifications/email-routing.js";
import { answersInput, checkSubmission, readAnswers } from "./contact-form.js";
import { loadContactForm } from "./contact-form.routes.js";
import { CALLBACK_SUBJECT, INQUIRY_NOTIFICATION } from "./emails.js";
import { checkRequest } from "./request-form.js";
import { loadRequestForm } from "./request-form.routes.js";

/** The contact form (docs/API_CONTRACTS.md §5) and the admin inbox (§6.5). */

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const inquiryInput = z.object({
  name: text(2, 100),
  email: z.email().max(254),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || (/^[\d\s+()-]+$/.test(v) && v.replace(/\D/g, "").length >= 7), { message: "invalid_phone" })
    .nullish()
    .transform((v) => v || null),
  // Whether these two are asked, and required, is the contact form's choice (contact-form.ts).
  subject: z.string().trim().max(120).default(""),
  message: z.string().trim().max(5000).default(""),
  /** Answers to the fields admins added, by field key. */
  answers: answersInput,
  locale: z.enum(LOCALES).default("ka"),
  turnstileToken: z.string().max(2048).optional(),
});

/**
 * A callback request (the website's "Request a call" dialog): a name, a phone number, the service
 * it is about and the answers to the admin's own fields (Admin › Inquiries › Request form). No
 * email column, so the visitor gets no acknowledgement and the inquiry is stored with an empty
 * email; the admin calls back.
 */
const callbackInput = z.object({
  name: text(2, 100),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((v) => /^[\d\s+()-]+$/.test(v) && v.replace(/\D/g, "").length >= 7, { message: "invalid_phone" }),
  service: z.string().trim().max(120).default(""),
  /** The chosen service's address name: decides who is emailed (Admin › Email notifications). */
  serviceSlug: z.string().trim().max(80).optional().catch(undefined),
  answers: answersInput,
  locale: z.enum(LOCALES).default("ka"),
  turnstileToken: z.string().max(2048).optional(),
});

/** The form-dependent parts of a request whose basics failed, read leniently (for the form's own checks). */
const lenientCallback = z.object({
  service: callbackInput.shape.service.catch(""),
  answers: answersInput.catch({}),
  locale: callbackInput.shape.locale.catch("ka"),
});

/** The form-dependent parts of a message whose basics failed, read leniently (for the form's own checks). */
const lenientInput = z.object({
  phone: inquiryInput.shape.phone.catch(null),
  subject: inquiryInput.shape.subject.catch(""),
  message: inquiryInput.shape.message.catch(""),
  answers: answersInput.catch({}),
  locale: inquiryInput.shape.locale.catch("ka"),
});

type InquiryRow = Prisma.InquiryGetPayload<object>;

const toSummary = (i: InquiryRow) => ({
  id: i.id,
  name: i.name,
  email: i.email,
  phone: i.phone,
  subject: i.subject,
  message: i.message,
  answers: readAnswers(i.answers),
  status: inquiryStatus.toApi(i.status),
  createdAt: i.createdAt.toISOString(),
});

const toNote = (n: { id: string; text: string; createdAt: Date }) => ({ id: n.id, text: n.text, createdAt: n.createdAt.toISOString() });

/** A visitor's message: one transaction stores it, notifies the admin and queues the email. */
export function publicInquiryRoutes({
  prisma,
  clock,
  spamCheck,
  limiters,
}: {
  prisma: PrismaClient;
  clock: Clock;
  spamCheck: SpamCheck | null;
  limiters: RequestHandler[];
}) {
  const router = Router();

  router.post("/", ...limiters, async (req, res) => {
    // Honeypot: a hidden field people never fill in. Bots get the same answer, and nothing is kept.
    const honeypot = (req.body as { website?: unknown } | undefined)?.website;
    if (typeof honeypot === "string" && honeypot.trim() !== "") {
      res.status(201).json({ received: true });
      return;
    }
    // The form as it is now: whether it takes messages, which fields count and are required, the
    // admin's own fields, and who hears about the message.
    const { fields: form, settings } = await loadContactForm(prisma);
    if (!settings.accepting) {
      throw new AppError(503, "FORM_CLOSED", "The contact form is not taking messages right now.");
    }
    // Unknown fields (including the empty honeypot) are dropped by the schema. The form's own
    // checks run even when the basics failed, so the visitor sees every problem at once.
    const parsed = inquiryInput.safeParse(req.body);
    const formPart = parsed.success ? parsed.data : lenientInput.parse(req.body ?? {});
    const { errors, value: checked } = checkSubmission(form, formPart, formPart.locale);
    const fieldErrors = parsed.success ? errors : { ...errors, ...toFieldErrors(parsed.error) };
    if (!parsed.success || Object.keys(errors).length) {
      throw new AppError(400, "VALIDATION_FAILED", "Request validation failed.", { fieldErrors });
    }
    const input = parsed.data;
    if (spamCheck && !(await spamCheck(input.turnstileToken, req.ip))) {
      throw new AppError(403, "SPAM_CHECK_FAILED", "The spam check failed. Please try again.");
    }

    const now = clock.now();
    await prisma.$transaction(async (tx) => {
      const inquiry = await tx.inquiry.create({
        data: {
          name: input.name,
          email: input.email,
          phone: checked.phone,
          subject: checked.subject,
          message: checked.message,
          answers: checked.answers,
          createdAt: now,
        },
      });
      await tx.notification.create({ data: { type: "NEW_INQUIRY", inquiryId: inquiry.id, createdAt: now } });
      await recordActivity(tx, { kind: "inquiry", message: `New inquiry from ${inquiry.name}`, at: now });
      // No email for the contact page's messages (the company's choice, 2026-12-14): they wait in
      // Admin › Inquiries, with the bell. Only call requests (POST /callback) email the company.
    });
    res.status(201).json({ received: true });
  });

  router.post("/callback", ...limiters, async (req, res) => {
    const honeypot = (req.body as { website?: unknown } | undefined)?.website;
    if (typeof honeypot === "string" && honeypot.trim() !== "") {
      res.status(201).json({ received: true });
      return;
    }
    // The request form as it is now: whether it takes requests, and which fields count.
    const { fields: form, settings } = await loadRequestForm(prisma);
    if (!settings.accepting) {
      throw new AppError(503, "FORM_CLOSED", "The request form is not taking requests right now.");
    }
    // The form's own checks run even when the basics failed, so the visitor sees every problem at once.
    const parsed = callbackInput.safeParse(req.body);
    const formPart = parsed.success ? parsed.data : lenientCallback.parse(req.body ?? {});
    const hasServices = (await prisma.service.count({ where: { visible: true } })) > 0;
    const { errors, value: checked } = checkRequest(form, formPart, formPart.locale, hasServices);
    if (!parsed.success || Object.keys(errors).length) {
      const fieldErrors = parsed.success ? errors : { ...errors, ...toFieldErrors(parsed.error) };
      throw new AppError(400, "VALIDATION_FAILED", "Request validation failed.", { fieldErrors });
    }
    const input = parsed.data;
    if (spamCheck && !(await spamCheck(input.turnstileToken, req.ip))) {
      throw new AppError(403, "SPAM_CHECK_FAILED", "The spam check failed. Please try again.");
    }

    const now = clock.now();
    await prisma.$transaction(async (tx) => {
      const inquiry = await tx.inquiry.create({
        data: {
          name: input.name,
          email: "",
          phone: input.phone,
          subject: checked.service || CALLBACK_SUBJECT,
          message: "",
          answers: checked.answers,
          createdAt: now,
        },
      });
      await tx.notification.create({ data: { type: "NEW_INQUIRY", inquiryId: inquiry.id, createdAt: now } });
      await recordActivity(tx, { kind: "inquiry", message: `New callback request from ${inquiry.name}`, at: now });
      // Who hears about it: Admin › Email notifications, by the service asked about (the company
      // inbox when nobody is chosen for it).
      const recipients = await recipientsFor(tx, "call_request", { serviceId: await serviceIdOf(tx, checked.service, input.serviceSlug) });
      await tx.emailMessage.createMany({
        data: recipients.map((recipient) => ({
          locale: input.locale,
          payload: { inquiryId: inquiry.id },
          nextAttemptAt: now,
          recipient,
          template: INQUIRY_NOTIFICATION,
        })),
      });
    });
    res.status(201).json({ received: true });
  });

  return router;
}

/**
 * The service a call request is about, by its address name, or else by its title in any language
 * (older pages send only the title). Null when there is none or it can't be found.
 */
async function serviceIdOf(db: Prisma.TransactionClient, title: string, slug: string | undefined): Promise<string | null> {
  if (!title) return null;
  if (slug) {
    const bySlug = await db.service.findUnique({ where: { slug }, select: { id: true } });
    if (bySlug) return bySlug.id;
  }
  const byTitle = await db.service.findFirst({
    where: { OR: [{ titleKa: title }, { titleEn: title }, { titleRu: title }] },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  return byTitle?.id ?? null;
}

const listQuery = z.object({
  status: z.enum(inquiryStatus.apiValues as [string, ...string[]]).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const idParam = z.uuid();
const notFound = () => new AppError(404, "NOT_FOUND", "That inquiry doesn't exist.");

export function adminInquiryRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  const actor = (req: { session?: { user: { id: string } } }) => req.session!.user.id;

  router.get("/", async (req, res) => {
    const query = parse(listQuery, req.query);
    const search: Prisma.InquiryWhereInput = query.q
      ? {
          OR: (["name", "email", "subject", "message"] as const).map((field) => ({
            [field]: { contains: query.q, mode: "insensitive" },
          })),
        }
      : {};
    const where: Prisma.InquiryWhereInput = {
      ...search,
      ...(query.status ? { status: inquiryStatus.fromApi(query.status) } : {}),
    };
    const [items, total, grouped] = await Promise.all([
      prisma.inquiry.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.inquiry.count({ where }),
      prisma.inquiry.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
    ]);
    const counts = { all: 0, new: 0, "in-progress": 0, resolved: 0 };
    for (const row of grouped) {
      counts[inquiryStatus.toApi(row.status)] = row._count._all;
      counts.all += row._count._all;
    }
    res.json({ items: items.map(toSummary), page: query.page, pageSize: query.pageSize, total, counts });
  });

  router.get("/:id", async (req, res) => {
    const inquiry = await prisma.inquiry.findUnique({
      where: { id: parse(idParam, req.params.id) },
      include: { notes: { orderBy: { createdAt: "asc" } } },
    });
    if (!inquiry) throw notFound();
    res.json({ ...toSummary(inquiry), notes: inquiry.notes.map(toNote) });
  });

  router.patch("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const { status } = parse(z.strictObject({ status: z.enum(inquiryStatus.apiValues as [string, ...string[]]) }), req.body);
    const updated = await prisma.inquiry.updateMany({ where: { id }, data: { status: inquiryStatus.fromApi(status) as InquiryStatus } });
    if (updated.count === 0) throw notFound();
    const inquiry = await prisma.inquiry.findUniqueOrThrow({ where: { id }, include: { notes: { orderBy: { createdAt: "asc" } } } });
    await recordActivity(prisma, { kind: "inquiry", message: `Inquiry from ${inquiry.name} marked ${status}`, actorId: actor(req) });
    res.json({ ...toSummary(inquiry), notes: inquiry.notes.map(toNote) });
  });

  router.delete("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const inquiry = await prisma.inquiry.findUnique({ where: { id }, select: { name: true } });
    if (!inquiry) throw notFound();
    await prisma.inquiry.delete({ where: { id } });
    await recordActivity(prisma, { kind: "inquiry", message: `Inquiry from ${inquiry.name} deleted`, actorId: actor(req) });
    res.status(204).end();
  });

  router.post("/:id/notes", async (req, res) => {
    const inquiryId = parse(idParam, req.params.id);
    const { text: noteText } = parse(z.strictObject({ text: text(1, 2000) }), req.body);
    if (!(await prisma.inquiry.findUnique({ where: { id: inquiryId }, select: { id: true } }))) throw notFound();
    const note = await prisma.inquiryNote.create({ data: { inquiryId, text: noteText } });
    res.status(201).json(toNote(note));
  });

  router.delete("/:id/notes/:noteId", async (req, res) => {
    const inquiryId = parse(idParam, req.params.id);
    const noteId = parse(idParam, req.params.noteId);
    const deleted = await prisma.inquiryNote.deleteMany({ where: { id: noteId, inquiryId } });
    if (deleted.count === 0) throw new AppError(404, "NOT_FOUND", "That note doesn't exist.");
    res.status(204).end();
  });

  return router;
}
