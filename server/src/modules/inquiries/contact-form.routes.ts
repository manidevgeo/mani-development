import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { parse } from "../../lib/validate.js";
import { localeQuery } from "../content/fields.js";
import { DEFAULT_FIELDS, DEFAULT_SETTINGS, readForm, readSettings, saveInput, toPublicFields, toPublicSettings } from "./contact-form.js";

/** The contact form's fields and settings: edited in Admin › Inquiries › Contact form, read by the website. */

export async function loadContactForm(prisma: PrismaClient) {
  const row = await prisma.contactForm.findUnique({ where: { id: 1 } });
  return { fields: readForm(row?.fields), settings: readSettings(row?.settings), updatedAt: row?.updatedAt.toISOString() ?? null };
}

export function adminContactFormRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();

  // `defaults` lets the admin start over with the original form; `siteEmail` is where
  // notifications go while no recipients are chosen.
  const respond = async () => {
    const site = await prisma.siteSettings.findUnique({ where: { id: 1 }, select: { email: true } });
    return { ...(await loadContactForm(prisma)), defaults: { fields: DEFAULT_FIELDS, settings: DEFAULT_SETTINGS }, siteEmail: site?.email ?? null };
  };

  router.get("/", async (_req, res) => {
    res.json(await respond());
  });

  router.put("/", async (req, res) => {
    const { fields, settings } = parse(saveInput, req.body);
    const was = settings && readSettings((await prisma.contactForm.findUnique({ where: { id: 1 }, select: { settings: true } }))?.settings);
    await prisma.contactForm.upsert({
      where: { id: 1 },
      create: { id: 1, fields, settings: settings ?? {} },
      update: settings ? { fields, settings } : { fields },
    });
    // Pausing or reopening the form is named in the activity log: it decides whether messages arrive.
    const switched = settings && was && settings.accepting !== was.accepting;
    const message = switched ? (settings.accepting ? "Contact form reopened" : "Contact form paused") : "Contact form updated";
    await recordActivity(prisma, { kind: "inquiry", message, actorId: req.session!.user.id });
    res.json(await respond());
  });

  return router;
}

export function publicContactFormRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  router.get("/", async (req, res) => {
    const { locale } = parse(localeQuery, req.query);
    const { fields, settings } = await loadContactForm(prisma);
    res.json({ fields: toPublicFields(fields, locale), settings: toPublicSettings(settings, locale) });
  });
  return router;
}
