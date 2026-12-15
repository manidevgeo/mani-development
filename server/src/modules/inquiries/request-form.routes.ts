import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import { parse } from "../../lib/validate.js";
import { localeQuery } from "../content/fields.js";
import {
  DEFAULT_REQUEST_FIELDS,
  DEFAULT_REQUEST_SETTINGS,
  readRequestForm,
  readRequestSettings,
  requestSaveInput,
  toPublicRequestFields,
  toPublicRequestSettings,
} from "./request-form.js";

/** The request form's fields and settings: edited in Admin › Inquiries › Request form, read by the website. */

export async function loadRequestForm(prisma: PrismaClient) {
  const row = await prisma.requestForm.findUnique({ where: { id: 1 } });
  return { fields: readRequestForm(row?.fields), settings: readRequestSettings(row?.settings), updatedAt: row?.updatedAt.toISOString() ?? null };
}

export function adminRequestFormRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();

  // `defaults` lets the admin start over with the original form.
  const respond = async () => ({
    ...(await loadRequestForm(prisma)),
    defaults: { fields: DEFAULT_REQUEST_FIELDS, settings: DEFAULT_REQUEST_SETTINGS },
  });

  router.get("/", async (_req, res) => {
    res.json(await respond());
  });

  router.put("/", async (req, res) => {
    const { fields, settings } = parse(requestSaveInput, req.body);
    const was = settings && (await loadRequestForm(prisma)).settings;
    await prisma.requestForm.upsert({
      where: { id: 1 },
      create: { id: 1, fields, settings: settings ?? {} },
      update: settings ? { fields, settings } : { fields },
    });
    // Pausing or reopening is named in the activity log: it decides whether requests arrive.
    const switched = settings && was && settings.accepting !== was.accepting;
    const message = switched ? (settings.accepting ? "Request form reopened" : "Request form paused") : "Request form updated";
    await recordActivity(prisma, { kind: "inquiry", message, actorId: req.session!.user.id });
    res.json(await respond());
  });

  return router;
}

export function publicRequestFormRoutes({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  router.get("/", async (req, res) => {
    const { locale } = parse(localeQuery, req.query);
    const { fields, settings } = await loadRequestForm(prisma);
    res.json({ fields: toPublicRequestFields(fields, locale), settings: toPublicRequestSettings(settings, locale) });
  });
  return router;
}
