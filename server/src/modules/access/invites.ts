import { createHash, randomBytes } from "node:crypto";
import type { Config } from "../../config/env.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity.js";
import type { Clock } from "../../lib/clock.js";
import { AppError } from "../../lib/errors.js";
import type { AuthService } from "../auth/auth.service.js";
import { inviteEmail } from "../auth/emails.js";
import { checkPasswordPolicy, hashPassword } from "../auth/password.js";
import { createSession, sessionUserSelect, toSessionUser } from "../auth/session.js";

/**
 * Invitations (Admin › Users & roles). An Owner invites an email address into a role; the emailed
 * link holds a random token (only its SHA-256 is stored) and works once, for 7 days. Opening it,
 * the invitee chooses a name and password, and the account is created in that role.
 */

export const INVITE_TTL_MS = 7 * 86_400_000;

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const invalidInvite = () =>
  new AppError(400, "INVALID_OR_EXPIRED_TOKEN", "This invitation link is invalid, already used or expired. Ask for a new one.");

export const inviteLink = (config: Config, token: string) => `${config.publicSiteUrl}/admin/accept-invite#token=${token}`;

/**
 * Creates (or renews) the invitation for `email` and emails the link. Any earlier pending link for
 * the address stops working. Returns the link too, so the Owner can pass it on another way when
 * email is not set up.
 */
export async function issueInvite(
  deps: { config: Config; prisma: PrismaClient; clock: Clock; auth: AuthService },
  input: { email: string; roleId: string; invitedBy: { id: string; name: string } },
) {
  const { config, prisma, clock, auth } = deps;
  const now = clock.now();
  const role = await prisma.adminRole.findUnique({ where: { id: input.roleId }, select: { id: true, name: true } });
  if (!role) throw new AppError(422, "INVALID_REFERENCE", "That role doesn't exist.");
  if (await prisma.adminUser.findUnique({ where: { email: input.email }, select: { id: true } })) {
    throw new AppError(409, "ALREADY_MEMBER", "This email already has an account. Change its role in the list of people instead.");
  }

  const token = randomBytes(32).toString("base64url");
  const invite = await prisma.$transaction(async (tx) => {
    await tx.adminInvite.deleteMany({ where: { email: input.email, acceptedAt: null } });
    return tx.adminInvite.create({
      data: {
        email: input.email,
        roleId: role.id,
        tokenHash: tokenHash(token),
        invitedById: input.invitedBy.id,
        createdAt: now,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      },
      include: { role: { select: { id: true, name: true } }, invitedBy: { select: { name: true } } },
    });
  });
  const link = inviteLink(config, token);
  auth.sendLater(inviteEmail({ to: input.email, link, roleName: role.name, invitedBy: input.invitedBy.name }), "invite");
  auth.alertWatchers({ kind: "admin_invite", account: input.email, at: now.toISOString(), roleName: role.name, invitedBy: input.invitedBy.name });
  await recordActivity(prisma, { kind: "auth", message: `Invited ${input.email} as ${role.name}`, actorId: input.invitedBy.id, at: now });
  return { invite, link };
}

async function findLiveInvite(prisma: PrismaClient, token: string, now: Date) {
  const invite = await prisma.adminInvite.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { role: { select: { id: true, name: true } } },
  });
  if (!invite || invite.acceptedAt !== null || invite.expiresAt <= now) throw invalidInvite();
  return invite;
}

/** What the invitation page shows before the invitee signs up. */
export async function describeInvite(prisma: PrismaClient, clock: Clock, token: string) {
  const invite = await findLiveInvite(prisma, token, clock.now());
  return { email: invite.email, role: invite.role.name, expiresAt: invite.expiresAt.toISOString() };
}

/** Creates the account in the invited role, uses up the link and signs the new person in. */
export async function acceptInvite(
  deps: { prisma: PrismaClient; clock: Clock; auth: AuthService },
  input: { token: string; name: string; newPassword: string; userAgent?: string },
) {
  const { prisma, clock, auth } = deps;
  const now = clock.now();
  const invite = await findLiveInvite(prisma, input.token, now);

  // A weak password doesn't use up the link, so the invitee can try again.
  const problems = checkPasswordPolicy(input.newPassword, invite.email);
  if (problems.length) {
    throw new AppError(400, "VALIDATION_FAILED", "Request validation failed.", { fieldErrors: { newPassword: problems.map((code) => ({ code })) } });
  }
  const passwordHash = await hashPassword(input.newPassword);

  const user = await prisma.$transaction(async (tx) => {
    // Claim the link atomically: of two simultaneous requests, only one succeeds.
    const claimed = await tx.adminInvite.updateMany({ where: { id: invite.id, acceptedAt: null, expiresAt: { gt: now } }, data: { acceptedAt: now } });
    if (claimed.count !== 1) throw invalidInvite();
    if (await tx.adminUser.findUnique({ where: { email: invite.email }, select: { id: true } })) {
      throw new AppError(409, "ALREADY_MEMBER", "This email already has an account. Sign in instead.");
    }
    return tx.adminUser.create({
      data: { email: invite.email, name: input.name, passwordHash, roleId: invite.roleId, passwordChangedAt: now, lastLoginAt: now },
      select: sessionUserSelect,
    });
  });
  const session = await createSession(prisma, user.id, now, auth.sessionSettings, input.userAgent);
  await recordActivity(prisma, { kind: "auth", message: `Invitation accepted: ${user.email} (${invite.role.name})`, actorId: user.id, at: now });
  return { user: toSessionUser(user), ...session, now };
}
