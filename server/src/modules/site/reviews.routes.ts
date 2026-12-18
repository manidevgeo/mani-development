import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { Prisma, type PrismaClient, type ReviewStatus } from "../../generated/prisma/client.js";
import type { SpamCheck } from "../../integrations/turnstile.js";
import { recordActivity } from "../../lib/activity.js";
import type { Clock } from "../../lib/clock.js";
import { reviewStatus } from "../../lib/enum-map.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import { LOCALES } from "../media/media.serialize.js";
import { recipientsFor } from "../notifications/email-routing.js";
import { REVIEW_NOTIFICATION } from "../notifications/emails.js";

/** Visitor reviews: the public form and the list of approved ones. */

const PUBLIC_LIMIT = 30;
/** How many reviews the home page shows; the admin picks them in Admin › Reviews. */
export const HOME_LIMIT = 5;

const reviewInput = z.object({
  fullName: z.string().trim().min(2).max(100),
  text: z.string().trim().min(20).max(1000),
  rating: z.number().int().min(1).max(5),
  // Pages in a language the admin added send its own code: keep the review, file it under Georgian.
  locale: z.enum(LOCALES).catch("ka"),
  turnstileToken: z.string().max(2048).optional(),
});
// Only the fields above are read: a visitor can't send `status` (or anything else) to publish their
// own review. Every new review starts as `pending` and goes live only when an admin approves it.

export function publicReviewRoutes({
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

  // `?home=1`: only the ones the admin picked for the home page.
  router.get("/", async (req, res) => {
    const { home } = parse(z.object({ home: z.literal("1").optional() }), req.query);
    const reviews = await prisma.review.findMany({
      where: { status: reviewStatus.fromApi("approved"), ...(home ? { onHome: true } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: home ? HOME_LIMIT : PUBLIC_LIMIT,
    });
    res.json({
      items: reviews.map((r) => ({ id: r.id, fullName: r.fullName, text: r.text, rating: r.rating, createdAt: r.createdAt.toISOString() })),
    });
  });

  router.post("/", ...limiters, async (req, res) => {
    // Honeypot: a hidden field people never fill in. Bots get the same answer, and nothing is kept.
    const honeypot = (req.body as { website?: unknown } | undefined)?.website;
    if (typeof honeypot === "string" && honeypot.trim() !== "") {
      res.status(201).json({ received: true });
      return;
    }
    const input = parse(reviewInput, req.body);
    if (spamCheck && !(await spamCheck(input.turnstileToken, req.ip))) {
      throw new AppError(403, "SPAM_CHECK_FAILED", "The spam check failed. Please try again.");
    }

    const now = clock.now();
    await prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: { fullName: input.fullName, text: input.text, rating: input.rating, locale: input.locale, createdAt: now },
      });
      await recordActivity(tx, { kind: "review", message: `New review from ${input.fullName}`, at: now });
      // Whoever chose to hear about new reviews (Admin › Email notifications); nobody by default.
      const recipients = await recipientsFor(tx, "review_submitted");
      await tx.emailMessage.createMany({
        data: recipients.map((recipient) => ({ recipient, template: REVIEW_NOTIFICATION, locale: "en", payload: { reviewId: review.id }, nextAttemptAt: now })),
      });
    });
    res.status(201).json({ received: true });
  });

  return router;
}

const idParam = z.uuid();
const notFound = () => new AppError(404, "NOT_FOUND", "That review doesn't exist.");
/** Prisma's "record to update or delete was not found" (gone between the request and the write). */
const isMissing = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
const statusValues = reviewStatus.apiValues as [string, ...string[]];

const toAdmin = (r: Prisma.ReviewGetPayload<object>) => ({
  id: r.id,
  fullName: r.fullName,
  text: r.text,
  rating: r.rating,
  locale: r.locale,
  status: reviewStatus.toApi(r.status),
  onHome: r.onHome,
  reviewedAt: r.reviewedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
});

const ACTIVITY: Record<string, string> = { approved: "approved", rejected: "hidden", pending: "moved back to waiting" };

/** The message after a visitor sends a review, per language; "" = the website's built-in text. */
const thanksInput = z.strictObject({
  titleKa: z.string().trim().max(80),
  titleEn: z.string().trim().max(80),
  titleRu: z.string().trim().max(80),
  bodyKa: z.string().trim().max(300),
  bodyEn: z.string().trim().max(300),
  bodyRu: z.string().trim().max(300),
});

const thanksSelect = {
  reviewThanksTitleKa: true,
  reviewThanksTitleEn: true,
  reviewThanksTitleRu: true,
  reviewThanksBodyKa: true,
  reviewThanksBodyEn: true,
  reviewThanksBodyRu: true,
} as const;

const toThanks = (s: Prisma.SiteSettingsGetPayload<{ select: typeof thanksSelect }>) => ({
  titleKa: s.reviewThanksTitleKa,
  titleEn: s.reviewThanksTitleEn,
  titleRu: s.reviewThanksTitleRu,
  bodyKa: s.reviewThanksBodyKa,
  bodyEn: s.reviewThanksBodyEn,
  bodyRu: s.reviewThanksBodyRu,
});

export function adminReviewRoutes({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
  const router = Router();
  const actor = (req: { session?: { user: { id: string } } }) => req.session!.user.id;

  router.get("/message", async (_req, res) => {
    res.json(toThanks(await prisma.siteSettings.findUniqueOrThrow({ where: { id: 1 }, select: thanksSelect })));
  });

  router.put("/message", async (req, res) => {
    const input = parse(thanksInput, req.body);
    const saved = await prisma.siteSettings.update({
      where: { id: 1 },
      data: {
        reviewThanksTitleKa: input.titleKa,
        reviewThanksTitleEn: input.titleEn,
        reviewThanksTitleRu: input.titleRu,
        reviewThanksBodyKa: input.bodyKa,
        reviewThanksBodyEn: input.bodyEn,
        reviewThanksBodyRu: input.bodyRu,
      },
      select: thanksSelect,
    });
    await recordActivity(prisma, { kind: "review", message: "Review thank-you message updated", actorId: actor(req) });
    res.json(toThanks(saved));
  });

  router.get("/", async (req, res) => {
    // Without `pageSize` every matching review is listed; the counts never depend on it.
    const query = parse(
      z.object({ status: z.enum(statusValues).optional(), pageSize: z.coerce.number().int().min(1).max(100).optional() }),
      req.query,
    );
    const [items, grouped, home] = await Promise.all([
      prisma.review.findMany({
        where: query.status ? { status: reviewStatus.fromApi(query.status) as ReviewStatus } : {},
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: query.pageSize,
      }),
      prisma.review.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.review.count({ where: { onHome: true } }),
    ]);
    const counts = { all: 0, pending: 0, approved: 0, rejected: 0, home };
    for (const row of grouped) {
      counts[reviewStatus.toApi(row.status) as keyof typeof counts] = row._count._all;
      counts.all += row._count._all;
    }
    res.json({ items: items.map(toAdmin), counts });
  });

  // Approve, hide or move back to waiting (`status`), and pick it for the home page or take it off
  // (`onHome`). Only approved reviews can be on the home page, at most HOME_LIMIT of them; one that
  // stops being approved leaves the home page.
  router.patch("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const input = parse(
      z
        .strictObject({ status: z.enum(statusValues).optional(), onHome: z.boolean().optional() })
        .refine((v) => v.status !== undefined || v.onHome !== undefined, { message: "Send a status or onHome." }),
      req.body,
    );
    const { review, before } = await prisma.$transaction(async (tx) => {
      const before = await tx.review.findUnique({ where: { id } });
      if (!before) throw notFound();
      const approved = (input.status ?? reviewStatus.toApi(before.status)) === "approved";
      if (input.onHome && !approved) {
        throw new AppError(409, "REVIEW_NOT_APPROVED", "Approve the review before showing it on the home page.");
      }
      const onHome = approved && (input.onHome ?? before.onHome);
      if (onHome && !before.onHome && (await tx.review.count({ where: { onHome: true } })) >= HOME_LIMIT) {
        throw new AppError(409, "HOME_REVIEWS_FULL", `The home page shows at most ${HOME_LIMIT} reviews. Take one off first.`);
      }
      const review = await tx.review
        .update({
          where: { id },
          data: {
            onHome,
            ...(input.status ? { status: reviewStatus.fromApi(input.status) as ReviewStatus, reviewedAt: clock.now() } : {}),
          },
        })
        .catch((error: unknown) => {
          throw isMissing(error) ? notFound() : error;
        });
      return { review, before };
    });
    if (input.status) {
      await recordActivity(prisma, { kind: "review", message: `Review ${ACTIVITY[input.status]}: ${review.fullName}`, actorId: actor(req) });
    }
    if (input.onHome !== undefined && review.onHome !== before.onHome) {
      const message = review.onHome ? "Review shown on the home page" : "Review taken off the home page";
      await recordActivity(prisma, { kind: "review", message: `${message}: ${review.fullName}`, actorId: actor(req) });
    }
    res.json(toAdmin(review));
  });

  router.delete("/:id", async (req, res) => {
    const id = parse(idParam, req.params.id);
    const review = await prisma.review.delete({ where: { id }, select: { fullName: true } }).catch((error: unknown) => {
      throw isMissing(error) ? notFound() : error;
    });
    await recordActivity(prisma, { kind: "review", message: `Review deleted: ${review.fullName}`, actorId: actor(req) });
    res.status(204).end();
  });

  return router;
}
