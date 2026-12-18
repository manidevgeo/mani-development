import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import type { Clock } from "../../lib/clock.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import { forbidden } from "../access/permissions.js";
import { changesSecurityEvents, DEFAULT_ROUTING, loadRouting, MAX_RECIPIENTS, routingInput } from "./email-routing.js";
import { EMAIL_TEST } from "./emails.js";

/** Admin › Email notifications (settings area). Account alerts can be routed by Owners only. */
export function adminEmailRoutingRoutes({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
  const router = Router();

  const respond = async (isOwner: boolean) => {
    const [routing, site, services] = await Promise.all([
      loadRouting(prisma),
      prisma.siteSettings.findUnique({ where: { id: 1 }, select: { email: true } }),
      prisma.service.findMany({ orderBy: { position: "asc" }, select: { id: true, titleKa: true, titleEn: true, titleRu: true, visible: true } }),
    ]);
    // A deleted service drops out of every address's list.
    const known = new Set(services.map((s) => s.id));
    const kept = (ids: string[]) => ids.filter((id) => known.has(id));
    return {
      ...routing,
      companyServices: kept(routing.companyServices),
      recipients: routing.recipients.map((r) => ({ ...r, services: kept(r.services) })),
      companyEmail: site?.email ?? null,
      defaults: DEFAULT_ROUTING,
      maxRecipients: MAX_RECIPIENTS,
      canEditSecurity: isOwner,
      // The services a call request can be about, to choose from.
      services,
    };
  };
  const isOwner = (req: { session?: { user: { role: { isOwner: boolean } } } }) => req.session!.user.role.isOwner;

  router.get("/", async (req, res) => {
    res.json(await respond(isOwner(req)));
  });

  router.put("/", async (req, res) => {
    const next = parse(routingInput, req.body);
    const was = await loadRouting(prisma);
    if (!isOwner(req) && changesSecurityEvents(was, next)) {
      throw forbidden("Only an Owner can choose who is told about passwords and invitations.");
    }
    await prisma.emailRouting.upsert({ where: { id: 1 }, create: { id: 1, settings: next }, update: { settings: next } });
    await recordActivity(prisma, { kind: "settings", message: "Email notifications updated", actorId: req.session!.user.id });
    res.json(await respond(isOwner(req)));
  });

  /** A short test email, to check an address works. Only to the company inbox or a saved recipient. */
  router.post("/test", async (req, res) => {
    const { email } = parse(z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) }), req.body);
    const [routing, site] = await Promise.all([loadRouting(prisma), prisma.siteSettings.findUnique({ where: { id: 1 }, select: { email: true } })]);
    const known = [site?.email.toLowerCase(), ...routing.recipients.map((r) => r.email)].includes(email);
    if (!known) throw new AppError(400, "UNKNOWN_RECIPIENT", "Save the address first, then send it a test.");
    const now = clock.now();
    await prisma.emailMessage.create({
      data: { recipient: email, template: EMAIL_TEST, locale: "en", payload: { requestedBy: req.session!.user.name }, nextAttemptAt: now },
    });
    res.status(202).json({ queued: true });
  });

  return router;
}
