import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

/**
 * Who is emailed about what (Admin › Email notifications): one row, as JSON, checked here on every
 * save. The company inbox (the email in Admin › Settings) and up to ten more addresses each choose
 * the emails they get.
 *
 * Business emails carry the whole message: a call request, a new review waiting for approval.
 * Call requests can also be split by service: an address with services chosen gets only the
 * requests about those services (one with none chosen gets them all). A request that reaches
 * nobody that way still goes to the company inbox, so none is lost.
 * Account emails are security alerts: they say that a password reset was asked for, a password
 * was changed, or someone was invited, and to which account. They never carry the reset or invite
 * link, which goes only to the account's own address: a copy of it in a shared inbox would let
 * anyone reading that inbox take over the account.
 */

export const EMAIL_EVENTS = ["call_request", "review_submitted", "password_reset", "password_changed", "admin_invite"] as const;
export type EmailEvent = (typeof EMAIL_EVENTS)[number];
/** The account events: only an Owner may change who hears about them. */
export const SECURITY_EVENTS: readonly EmailEvent[] = ["password_reset", "password_changed", "admin_invite"];
export const MAX_RECIPIENTS = 10;

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const events = z
  .array(z.enum(EMAIL_EVENTS))
  .max(EMAIL_EVENTS.length)
  .transform((list) => EMAIL_EVENTS.filter((e) => list.includes(e)));

/** The services (ids) whose call requests an address gets; empty = every request. */
const services = z
  .array(z.uuid())
  .max(100)
  .transform((list) => [...new Set(list)]);

const recipientInput = z.strictObject({
  email,
  /** Who or what the address is, for the admin, e.g. "Sales team". */
  label: z.string().trim().max(60).default(""),
  events: events.default([]),
  /** For call requests: only those about these services; empty = all of them. */
  services: services.default([]),
  /** Paused: kept on the list, sent nothing. */
  paused: z.boolean().default(false),
});
export type EmailRecipient = z.output<typeof recipientInput>;

export const routingInput = z.strictObject({
  /** What the company inbox (Admin › Settings) is sent. */
  companyEvents: events.default(["call_request"]),
  /** For the company inbox's call requests: only those about these services; empty = all of them. */
  companyServices: services.default([]),
  recipients: z
    .array(recipientInput)
    .max(MAX_RECIPIENTS)
    .default([])
    .superRefine((list, ctx) => {
      const seen = new Set<string>();
      list.forEach((r, i) => {
        if (seen.has(r.email)) ctx.addIssue({ code: "custom", path: [i, "email"], message: "duplicate_email" });
        seen.add(r.email);
      });
    }),
});
export type EmailRouting = z.output<typeof routingInput>;
export const DEFAULT_ROUTING: EmailRouting = routingInput.parse({});

export function readRouting(stored: unknown): EmailRouting {
  const parsed = routingInput.safeParse(stored ?? {});
  return parsed.success ? parsed.data : DEFAULT_ROUTING;
}

type Db = Pick<PrismaClient, "emailRouting" | "siteSettings"> | Prisma.TransactionClient;

export async function loadRouting(db: Db): Promise<EmailRouting> {
  return readRouting((await db.emailRouting.findUnique({ where: { id: 1 } }))?.settings);
}

/** What an email is about: for a call request, the service the visitor chose (its id), if any. */
export type EmailContext = { serviceId?: string | null };

/**
 * Whether an address limited to `chosen` services gets a call request about `serviceId`. No services
 * chosen = every request; a request without a service goes only to addresses without a limit.
 */
const coversService = (chosen: readonly string[], serviceId: string | null | undefined) =>
  chosen.length === 0 || (!!serviceId && chosen.includes(serviceId));

/** The addresses that get `event`, given the saved routing and the company inbox. */
export function recipientsOf(routing: EmailRouting, event: EmailEvent, companyEmail: string | null, context: EmailContext = {}): string[] {
  const company = companyEmail?.trim().toLowerCase() || null;
  const covers = (chosen: readonly string[]) => event !== "call_request" || coversService(chosen, context.serviceId);
  const list = new Set<string>();
  if (company && routing.companyEvents.includes(event) && covers(routing.companyServices)) list.add(company);
  for (const r of routing.recipients) if (!r.paused && r.events.includes(event) && covers(r.services)) list.add(r.email);
  // A call request can't be sent again by the visitor: with nobody chosen, the company inbox gets it.
  if (event === "call_request" && list.size === 0 && company) list.add(company);
  return [...list];
}

/** Who is emailed about `event` right now. */
export async function recipientsFor(db: Db, event: EmailEvent, context: EmailContext = {}): Promise<string[]> {
  const [routing, site] = await Promise.all([loadRouting(db), db.siteSettings.findUnique({ where: { id: 1 }, select: { email: true } })]);
  return recipientsOf(routing, event, site?.email ?? null, context);
}

/** Whether a save changes who hears about the account events. */
export function changesSecurityEvents(was: EmailRouting, next: EmailRouting): boolean {
  const view = (r: EmailRouting) =>
    JSON.stringify({
      company: r.companyEvents.filter((e) => SECURITY_EVENTS.includes(e)),
      recipients: r.recipients
        .map((x) => ({ email: x.email, paused: x.paused, events: x.events.filter((e) => SECURITY_EVENTS.includes(e)) }))
        .filter((x) => x.events.length)
        .sort((a, b) => a.email.localeCompare(b.email)),
    });
  return view(was) !== view(next);
}
