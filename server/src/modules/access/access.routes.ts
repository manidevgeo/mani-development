import { Router } from "express";
import { z } from "zod";
import type { Config } from "../../config/env.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import type { Clock } from "../../lib/clock.js";
import { AppError } from "../../lib/errors.js";
import { parse } from "../../lib/validate.js";
import { normalizeEmail } from "../auth/admin-accounts.js";
import type { AuthService } from "../auth/auth.service.js";
import { isUniqueViolation } from "../content/fields.js";
import { issueInvite } from "./invites.js";
import { forbidden, permissionsInput, sitePermissions, toSessionRole } from "./permissions.js";

/**
 * People, invitations and roles (Admin › Users & roles). Mounted behind requireOwner in app.ts:
 * only Owners see or change any of it, so nobody can raise their own rights.
 */

const id = z.uuid();
const email = z.string().max(254).transform(normalizeEmail).pipe(z.email());
const roleBody = z.strictObject({
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().max(200).default(""),
  permissions: permissionsInput,
  /** Only the website's "Edit page" button, no admin panel; `permissions` are then the fixed ones. */
  siteOnly: z.boolean().default(false),
}).transform((role) => (role.siteOnly ? { ...role, permissions: sitePermissions() } : role));

const notFound = (what: string) => new AppError(404, "NOT_FOUND", `That ${what} doesn't exist.`);
const roleNameTaken = () => new AppError(409, "ROLE_NAME_TAKEN", "Another role already has that name.");

const roleSelect = { id: true, name: true, description: true, isOwner: true, siteOnly: true, permissions: true, _count: { select: { users: true, invites: { where: { acceptedAt: null } } } } } as const;

type RoleRow = { id: string; name: string; description: string; isOwner: boolean; siteOnly: boolean; permissions: unknown; _count: { users: number; invites: number } };
const toRole = (r: RoleRow) => ({
  ...toSessionRole(r),
  description: r.description,
  people: r._count.users,
  pendingInvites: r._count.invites,
});

const toInvite = (i: { id: string; email: string; createdAt: Date; expiresAt: Date; role: { id: string; name: string }; invitedBy: { name: string } | null }, now: Date) => ({
  id: i.id,
  email: i.email,
  role: i.role,
  invitedBy: i.invitedBy?.name ?? null,
  createdAt: i.createdAt.toISOString(),
  expiresAt: i.expiresAt.toISOString(),
  expired: i.expiresAt <= now,
});

export function adminAccessRoutes({ config, prisma, clock, auth }: { config: Config; prisma: PrismaClient; clock: Clock; auth: AuthService }) {
  const router = Router();
  // Whether invitations actually go out by email. Until SMTP is set up they don't, and the panel
  // tells the Owner to pass the link on themselves.
  const emailSent = config.mailTransport === "smtp";

  // ── People ───────────────────────────────────────────────────────────────

  router.get("/people", async (req, res) => {
    const now = clock.now();
    const [users, invites] = await Promise.all([
      prisma.adminUser.findMany({
        orderBy: [{ createdAt: "asc" }],
        select: { id: true, name: true, email: true, lastLoginAt: true, createdAt: true, role: { select: { id: true, name: true, isOwner: true } } },
      }),
      prisma.adminInvite.findMany({
        where: { acceptedAt: null },
        orderBy: { createdAt: "desc" },
        include: { role: { select: { id: true, name: true } }, invitedBy: { select: { name: true } } },
      }),
    ]);
    res.json({
      people: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
        isYou: u.id === req.session!.user.id,
      })),
      invites: invites.map((i) => toInvite(i, now)),
    });
  });

  router.patch("/people/:id", async (req, res) => {
    const userId = parse(id, req.params.id);
    const { roleId } = parse(z.strictObject({ roleId: id }), req.body);
    // An Owner can't change their own role: there is always at least one Owner, and nobody locks
    // themselves out by accident.
    if (userId === req.session!.user.id) throw forbidden("You can't change your own role. Ask another Owner.");
    const role = await prisma.adminRole.findUnique({ where: { id: roleId }, select: { name: true } });
    if (!role) throw new AppError(422, "INVALID_REFERENCE", "That role doesn't exist.");
    const updated = await prisma.adminUser.updateMany({ where: { id: userId }, data: { roleId } });
    if (updated.count === 0) throw notFound("person");
    const user = await prisma.adminUser.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    await recordActivity(prisma, { kind: "auth", message: `Role changed: ${user.email} is now ${role.name}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  router.delete("/people/:id", async (req, res) => {
    const userId = parse(id, req.params.id);
    if (userId === req.session!.user.id) throw forbidden("You can't remove your own account. Ask another Owner.");
    const user = await prisma.adminUser.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) throw notFound("person");
    // Their sessions and reset links go with them; what they made stays, without their name.
    await prisma.adminUser.delete({ where: { id: userId } });
    await recordActivity(prisma, { kind: "auth", message: `Access removed: ${user.email}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  // ── Invitations ──────────────────────────────────────────────────────────

  router.post("/invites", async (req, res) => {
    const body = parse(z.strictObject({ email, roleId: id }), req.body);
    const me = req.session!.user;
    const { invite, link } = await issueInvite({ config, prisma, clock, auth }, { email: body.email, roleId: body.roleId, invitedBy: me });
    res.status(201).json({ invite: toInvite(invite, clock.now()), link, emailSent });
  });

  // A fresh link (and email) for a pending invitation; the old link stops working.
  router.post("/invites/:id/renew", async (req, res) => {
    const invite = await prisma.adminInvite.findFirst({ where: { id: parse(id, req.params.id), acceptedAt: null }, select: { email: true, roleId: true } });
    if (!invite) throw notFound("invitation");
    const result = await issueInvite({ config, prisma, clock, auth }, { ...invite, invitedBy: req.session!.user });
    res.json({ invite: toInvite(result.invite, clock.now()), link: result.link, emailSent });
  });

  router.delete("/invites/:id", async (req, res) => {
    const invite = await prisma.adminInvite.findFirst({ where: { id: parse(id, req.params.id), acceptedAt: null }, select: { id: true, email: true } });
    if (!invite) throw notFound("invitation");
    await prisma.adminInvite.delete({ where: { id: invite.id } });
    await recordActivity(prisma, { kind: "auth", message: `Invitation cancelled: ${invite.email}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  // ── Roles ────────────────────────────────────────────────────────────────

  router.get("/roles", async (_req, res) => {
    const roles = await prisma.adminRole.findMany({ orderBy: [{ isOwner: "desc" }, { name: "asc" }], select: roleSelect });
    res.json({ items: roles.map(toRole) });
  });

  router.post("/roles", async (req, res) => {
    const body = parse(roleBody, req.body);
    try {
      const role = await prisma.adminRole.create({ data: body, select: roleSelect });
      await recordActivity(prisma, { kind: "auth", message: `Role created: ${role.name}`, actorId: req.session!.user.id });
      res.status(201).json(toRole(role));
    } catch (error) {
      if (isUniqueViolation(error)) throw roleNameTaken();
      throw error;
    }
  });

  router.put("/roles/:id", async (req, res) => {
    const roleId = parse(id, req.params.id);
    const body = parse(roleBody, req.body);
    const existing = await prisma.adminRole.findUnique({ where: { id: roleId }, select: { isOwner: true } });
    if (!existing) throw notFound("role");
    if (existing.isOwner) throw forbidden("The Owner role always has full access and can't be changed.");
    try {
      // Takes effect at once: every request reads the role afresh.
      const role = await prisma.adminRole.update({ where: { id: roleId }, data: body, select: roleSelect });
      await recordActivity(prisma, { kind: "auth", message: `Role changed: ${role.name}`, actorId: req.session!.user.id });
      res.json(toRole(role));
    } catch (error) {
      if (isUniqueViolation(error)) throw roleNameTaken();
      throw error;
    }
  });

  router.delete("/roles/:id", async (req, res) => {
    const role = await prisma.adminRole.findUnique({ where: { id: parse(id, req.params.id) }, select: roleSelect });
    if (!role) throw notFound("role");
    if (role.isOwner) throw forbidden("The Owner role can't be deleted.");
    if (role._count.users > 0 || role._count.invites > 0) {
      throw new AppError(409, "ROLE_IN_USE", "People or invitations still use this role. Give them another role first.", {
        people: role._count.users,
        pendingInvites: role._count.invites,
      });
    }
    // Accepted invitations keep a reference only for history; they go with the role.
    await prisma.$transaction([prisma.adminInvite.deleteMany({ where: { roleId: role.id } }), prisma.adminRole.delete({ where: { id: role.id } })]);
    await recordActivity(prisma, { kind: "auth", message: `Role deleted: ${role.name}`, actorId: req.session!.user.id });
    res.status(204).end();
  });

  return router;
}
