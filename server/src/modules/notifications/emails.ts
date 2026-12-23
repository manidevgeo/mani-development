import { brandImages, buttons, esc, escLines, eyebrow, footerBand, heading, layout, panel, paragraph, quote, ruledList, subheading, type Lang } from "../../emails/brand.js";
import type { EmailMessage } from "../../integrations/mailer.js";
import type { EmailEvent } from "./email-routing.js";

/**
 * Emails to the addresses chosen in Admin › Email notifications, in English like the admin panel:
 * a new review, alerts about admin accounts, and a test. Visitor text is escaped in the HTML.
 *
 * `adminLinks`: whether the email leads to the admin panel (buttons, links and mentions). Only the
 * company inbox gets those (jobs/email-outbox.ts); the other addresses get the news alone.
 */

export const EMAIL_TEST = "email-test";
export const ACCOUNT_ALERT = "account-alert";
export const REVIEW_NOTIFICATION = "review-notification";

const lang: Lang = "en";
const COMPANY = "MANI DEVELOPMENT";

/** "4 Dec 2026, 16:27" in Tbilisi time, where the company works. */
const tbilisiTime = (date: Date) =>
  `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tbilisi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date)} (Tbilisi)`;

/** Visitor text in a header: line breaks and runs of spaces become one space. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

const WHY: Record<EmailEvent | "test", string> = {
  call_request: "call requests",
  review_submitted: "new reviews",
  password_reset: "password reset requests",
  password_changed: "password changes",
  admin_invite: "admin invitations",
  test: "test emails",
};

function frame(input: { to: string; site: string; title: string; preheader: string; body: string; at: Date; why: EmailEvent | "test"; adminLinks: boolean }): string {
  return layout({
    lang,
    title: input.title,
    preheader: input.preheader,
    homeUrl: input.site,
    companyName: COMPANY,
    body: input.body,
    footer: footerBand({
      lang,
      slogan: "Website notification",
      about: `Sent automatically by the website.${input.adminLinks ? " Choose who receives which emails in Admin › Email notifications." : ""}`,
      lines: [],
      links: [
        ...(input.adminLinks ? [{ label: "Email notifications", href: `${input.site}/admin/email-notifications` }] : []),
        { label: "Website", href: input.site },
      ],
      legal: `© ${input.at.getUTCFullYear()} ${COMPANY}`,
    }),
    note: `You receive these emails because ${input.to} is chosen to hear about ${WHY[input.why]}${input.adminLinks ? " (Admin › Email notifications)" : " from the website"}.`,
  });
}

// ── Test ─────────────────────────────────────────────────────────────────────────────────────

export function testEmail({ to, site, requestedBy, now = new Date(), adminLinks = false }: { to: string; site: string; requestedBy: string; now?: Date; adminLinks?: boolean }): EmailMessage {
  const who = oneLine(requestedBy) || "An admin";
  const body = [
    eyebrow("Email notifications · Test", lang),
    heading("This address works", lang),
    paragraph(`${esc(who)} sent this test from the admin panel. If you are reading it, emails from the website reach <strong class="ink" style="color:#010101;font-weight:700;">${esc(to)}</strong>.`, lang, { lead: true, top: 28 }),
    ruledList([{ label: "Sent", html: esc(tbilisiTime(now)) }], lang, 32),
    ...(adminLinks ? [buttons([{ label: "Open email notifications", href: `${site}/admin/email-notifications`, variant: "primary" }], lang)] : []),
  ].join("\n");
  return {
    to,
    subject: "Test email from the MANI DEVELOPMENT website",
    html: frame({ to, site, title: "Test email", preheader: `Emails from the website reach ${to}.`, body, at: now, why: "test", adminLinks }),
    images: brandImages(),
    text: [`${who} sent this test from the admin panel.`, `If you are reading it, emails from the website reach ${to}.`, ``, `Sent: ${tbilisiTime(now)}`].join("\n"),
  };
}

// ── New review ───────────────────────────────────────────────────────────────────────────────

const LANGUAGE_NAMES: Record<string, string> = { ka: "Georgian", en: "English", ru: "Russian" };

export function reviewNotification({
  to,
  site,
  review,
  adminLinks = false,
}: {
  to: string;
  site: string;
  adminLinks?: boolean;
  review: { id: string; fullName: string; text: string; rating: number; locale: string; createdAt: Date };
}): EmailMessage {
  const name = oneLine(review.fullName);
  const stars = "★".repeat(review.rating) + "☆".repeat(Math.max(0, 5 - review.rating));
  const adminUrl = `${site}/admin/reviews`;
  const body = [
    eyebrow("New review · Waiting for approval", lang),
    heading(`${esc(name)} left a review`, lang),
    paragraph(adminLinks ? "It is not on the website yet: approve or reject it in the admin panel." : "It is not on the website yet: it is waiting for approval.", lang, { lead: true, top: 28 }),
    ruledList(
      [
        { label: "Name", html: esc(name) },
        { label: "Rating", html: `${esc(stars)} (${review.rating} of 5)` },
        { label: "Language", html: esc(LANGUAGE_NAMES[review.locale] ?? review.locale) },
        { label: "Received", html: esc(tbilisiTime(review.createdAt)) },
      ],
      lang,
      32,
    ),
    subheading("Review", lang, 40),
    quote(escLines(review.text), lang),
    ...(adminLinks ? [buttons([{ label: "Review it in the admin panel", href: adminUrl, variant: "primary" }], lang)] : []),
  ].join("\n");
  return {
    to,
    subject: `New review (${review.rating}/5) — ${name}`.slice(0, 200),
    html: frame({ to, site, title: "New review", preheader: `${name} · ${review.rating} of 5 · waiting for approval`, body, at: review.createdAt, why: "review_submitted", adminLinks }),
    images: brandImages(),
    text: [
      `A visitor left a review. It is not on the website until it is approved.`,
      ``,
      `Name:     ${review.fullName}`,
      `Rating:   ${review.rating} of 5`,
      `Language: ${LANGUAGE_NAMES[review.locale] ?? review.locale}`,
      `Received: ${tbilisiTime(review.createdAt)}`,
      ``,
      review.text,
      ...(adminLinks ? [``, `Approve or reject it: ${adminUrl}`] : []),
    ].join("\n"),
  };
}

// ── Admin account alerts ─────────────────────────────────────────────────────────────────────

export type AccountAlert =
  | { kind: "password_reset"; account: string; at: string }
  | { kind: "password_changed"; account: string; at: string; how: "changed" | "reset" }
  | { kind: "admin_invite"; account: string; at: string; roleName: string; invitedBy: string };

/** A stored alert payload, checked (anything malformed is refused). */
export function readAccountAlert(payload: unknown): AccountAlert | null {
  const p = payload as Record<string, unknown> | null;
  if (!p || typeof p.account !== "string" || typeof p.at !== "string") return null;
  if (p.kind === "password_reset") return { kind: p.kind, account: p.account, at: p.at };
  if (p.kind === "password_changed") return { kind: p.kind, account: p.account, at: p.at, how: p.how === "reset" ? "reset" : "changed" };
  if (p.kind === "admin_invite" && typeof p.roleName === "string" && typeof p.invitedBy === "string") {
    return { kind: p.kind, account: p.account, at: p.at, roleName: p.roleName, invitedBy: p.invitedBy };
  }
  return null;
}

/**
 * Tells a chosen address about something that happened to an admin account. It carries no link
 * that acts on the account (those go only to the account's own email): just what, who and when.
 */
export function accountAlertEmail({ to, site, alert, adminLinks = false }: { to: string; site: string; alert: AccountAlert; adminLinks?: boolean }): EmailMessage {
  const at = new Date(alert.at);
  const when = tbilisiTime(at);
  const account = oneLine(alert.account);
  const usersUrl = `${site}/admin/users`;

  const copy =
    alert.kind === "password_reset"
      ? {
          eyebrow: "Security alert · Password reset",
          title: "A password reset was requested",
          lead: `Someone asked for a password reset link for the admin account <strong class="ink" style="color:#010101;font-weight:700;">${esc(account)}</strong>. The link was sent only to that account's own email address.`,
          plain: `Someone asked for a password reset link for the admin account ${account}. The link was sent only to that account's own email address.`,
          rows: [] as { label: string; value: string }[],
          advice: "If nobody on your team asked for it, the password stays the same as long as nobody opens the link. Ask the account's owner to ignore the email.",
          subject: `Password reset requested: ${account}`,
        }
      : alert.kind === "password_changed"
        ? {
            eyebrow: "Security alert · Password changed",
            title: "An admin password was changed",
            lead: `The password of the admin account <strong class="ink" style="color:#010101;font-weight:700;">${esc(account)}</strong> was ${alert.how === "reset" ? "reset with an email link" : "changed in the admin panel"}. All its devices were signed out.`,
            plain: `The password of the admin account ${account} was ${alert.how === "reset" ? "reset with an email link" : "changed in the admin panel"}. All its devices were signed out.`,
            rows: [{ label: "How", value: alert.how === "reset" ? "Reset by email link" : "Changed in the admin panel" }],
            advice: "If this wasn't expected, contact the account's owner and check Admin › Users & roles.",
            subject: `Admin password changed: ${account}`,
          }
        : {
            eyebrow: "Security alert · Invitation",
            title: "Someone was invited to the admin panel",
            lead: `<strong class="ink" style="color:#010101;font-weight:700;">${esc(oneLine(alert.invitedBy))}</strong> invited <strong class="ink" style="color:#010101;font-weight:700;">${esc(account)}</strong> to the admin panel. The invitation link was sent only to that address.`,
            plain: `${oneLine(alert.invitedBy)} invited ${account} to the admin panel. The invitation link was sent only to that address.`,
            rows: [
              { label: "Role", value: alert.roleName },
              { label: "Invited by", value: oneLine(alert.invitedBy) },
            ],
            advice: "If this wasn't expected, an Owner can cancel the invitation in Admin › Users & roles.",
            subject: `Admin invitation sent: ${account}`,
          };

  const body = [
    eyebrow(copy.eyebrow, lang),
    heading(esc(copy.title), lang),
    paragraph(copy.lead, lang, { lead: true, top: 28 }),
    ruledList([{ label: "Account", html: esc(account) }, ...copy.rows.map((r) => ({ label: r.label, html: esc(r.value) })), { label: "When", html: esc(when) }], lang, 32),
    panel(paragraph(esc(copy.advice), lang, { top: 0 })),
    ...(adminLinks ? [buttons([{ label: "Open users & roles", href: usersUrl, variant: "outline" }], lang)] : []),
  ].join("\n");

  return {
    to,
    subject: copy.subject.slice(0, 200),
    html: frame({ to, site, title: copy.title, preheader: `${account} · ${when}`, body, at, why: alert.kind, adminLinks }),
    images: brandImages(),
    text: [copy.plain, ``, `Account: ${account}`, ...copy.rows.map((r) => `${r.label}: ${r.value}`), `When:    ${when}`, ``, copy.advice, ...(adminLinks ? [``, `Users & roles: ${usersUrl}`] : [])].join(
      "\n",
    ),
  };
}
