import {
  brandImages,
  buttons,
  esc,
  eyebrow,
  footerBand,
  heading,
  languageDivider,
  layout,
  linkFallback,
  panel,
  paragraph,
  ruledList,
  type Lang,
} from "../../emails/brand.js";
import type { EmailMessage } from "../../integrations/mailer.js";

/**
 * Admin account emails, Georgian first, then English (docs/BACKEND_MASTER_PLAN.md Phase 4): a
 * designed HTML version (emails/brand.ts) and a plain-text one. They go only to the address
 * stored on the account, never to one typed into a form.
 */

const COMPANY = "MANI DEVELOPMENT";
const SEPARATOR = "\n\n— — —\n\n";

/** "2026-11-21 13:05" in Tbilisi time. */
function tbilisiTime(at: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tbilisi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** The website's address, taken from a link the email carries (they all point into the admin panel). */
const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/**
 * The shared frame of an admin email: the Georgian version, a divider, the English version,
 * then (for emails with a one-time link) the link as text, in case the button can't be pressed.
 */
function adminEmail(input: {
  to: string;
  title: string;
  preheader: string;
  site: string;
  ka: string;
  en: string;
  fallbackLink?: string;
  at: Date;
  /** The small print saying why this address got the email (default: it is an admin account's email). */
  note?: string[];
}): string {
  const site = input.site || "https://manidevelopment.ge";
  const body = [
    input.ka,
    languageDivider(),
    input.en,
    input.fallbackLink
      ? `${languageDivider(48)}${linkFallback("თუ ღილაკი არ მუშაობს, დააკოპირეთ ეს ბმული ბრაუზერში · If the button doesn't work, copy this link into your browser:", input.fallbackLink, "en", 0)}`
      : "",
  ].join("\n");
  return layout({
    lang: "ka",
    title: input.title,
    preheader: input.preheader,
    homeUrl: site,
    companyName: COMPANY,
    body,
    footer: footerBand({
      lang: "en",
      slogan: "ადმინისტრატორის პანელი · Admin panel",
      about: "ეს ავტომატური წერილია თქვენი ადმინისტრატორის ანგარიშის შესახებ. · An automatic email about your admin account.",
      lines: [],
      links: [
        { label: "Admin", href: `${site}/admin` },
        { label: hostOf(site), href: site },
      ],
      legal: `© ${input.at.getUTCFullYear()} ${COMPANY}`,
    }),
    note: input.note ?? [
      `ეს წერილი გაიგზავნა ${input.to}-ზე, რადგან ეს MANI DEVELOPMENT-ის ადმინისტრატორის ანგარიშის ელ-ფოსტაა.`,
      `This email was sent to ${input.to} because it is the email of a MANI DEVELOPMENT admin account.`,
    ],
  });
}

/** One language version: section name, heading with gold rule, then its blocks. */
const section = (lang: Lang, label: string, title: string, blocks: string[]) =>
  [`<div lang="${lang}">`, eyebrow(label, lang), heading(esc(title), lang), ...blocks, `</div>`].join("\n");

// ── Password reset ──────────────────────────────────────────────────────────────────────────

export function passwordResetEmail({ to, link, now = new Date() }: { to: string; link: string; now?: Date }): EmailMessage {
  const georgian = [
    "გამარჯობა,",
    "მივიღეთ მოთხოვნა MANI DEVELOPMENT-ის ადმინისტრატორის პაროლის აღდგენაზე. ახალი პაროლის დასაყენებლად გახსენით ეს ბმული 30 წუთის განმავლობაში:",
    link,
    "თუ ეს თქვენ არ მოგითხოვიათ, უბრალოდ უგულებელყავით ეს წერილი — პაროლი არ შეიცვლება.",
  ].join("\n\n");
  const english = [
    "Hello,",
    "To reset the password of your MANI DEVELOPMENT admin account, open this link within 30 minutes:",
    link,
    "If you didn't ask for this, ignore this email. Your password stays the same.",
  ].join("\n\n");

  const html = adminEmail({
    to,
    title: "Reset your MANI DEVELOPMENT admin password",
    preheader: "ახალი პაროლის დასაყენებლად ბმული 30 წუთი მოქმედებს. · The link to choose a new password works for 30 minutes.",
    site: originOf(link),
    at: now,
    ka: section("ka", "ადმინისტრატორის პანელი", "პაროლის აღდგენა", [
      paragraph(esc("მივიღეთ მოთხოვნა MANI DEVELOPMENT-ის ადმინისტრატორის პაროლის აღდგენაზე. ახალი პაროლის დასაყენებლად დააჭირეთ ღილაკს 30 წუთის განმავლობაში."), "ka", { lead: true, top: 28 }),
      buttons([{ label: "ახალი პაროლის დაყენება", href: link, variant: "primary" }], "ka", 32),
      paragraph(esc("თუ ეს თქვენ არ მოგითხოვიათ, უბრალოდ უგულებელყავით ეს წერილი — პაროლი არ შეიცვლება."), "ka", { top: 28 }),
    ]),
    en: section("en", "Admin panel", "Reset your password", [
      paragraph(esc("To reset the password of your MANI DEVELOPMENT admin account, use the button below within 30 minutes."), "en", { lead: true, top: 28 }),
      buttons([{ label: "Choose a new password", href: link, variant: "primary" }], "en", 32),
      paragraph(esc("If you didn't ask for this, ignore this email. Your password stays the same."), "en", { top: 28 }),
    ]),
    fallbackLink: link,
  });

  return { to, subject: "Reset your MANI DEVELOPMENT admin password", text: georgian + SEPARATOR + english, html, images: brandImages() };
}

// ── Password changed ────────────────────────────────────────────────────────────────────────

export function passwordChangedEmail({ to, at, resetPageUrl }: { to: string; at: Date; resetPageUrl: string }): EmailMessage {
  const when = tbilisiTime(at);
  const georgian = [
    "გამარჯობა,",
    `MANI DEVELOPMENT-ის ადმინისტრატორის პაროლი შეიცვალა ${when}-ზე (თბილისის დროით). ყველა მოწყობილობაზე სესია დასრულდა.`,
    `თუ ეს თქვენ არ გაგიკეთებიათ, დაუყოვნებლივ აღადგინეთ პაროლი: ${resetPageUrl}`,
    "და შეცვალეთ ამ ელფოსტის პაროლიც.",
  ].join("\n\n");
  const english = [
    "Hello,",
    `The password of your MANI DEVELOPMENT admin account was changed on ${when} (Tbilisi time). All devices have been signed out.`,
    `If this wasn't you, reset the password now: ${resetPageUrl}`,
    "and change the password of this email account too.",
  ].join("\n\n");

  const html = adminEmail({
    to,
    title: "Your MANI DEVELOPMENT admin password was changed",
    preheader: `პაროლი შეიცვალა ${when}-ზე. · Your password was changed on ${when} (Tbilisi time).`,
    site: originOf(resetPageUrl),
    at,
    ka: section("ka", "უსაფრთხოება", "პაროლი შეიცვალა", [
      paragraph(esc("MANI DEVELOPMENT-ის ადმინისტრატორის პაროლი შეიცვალა. ყველა მოწყობილობაზე სესია დასრულდა — ახალი პაროლით ხელახლა შედით."), "ka", { lead: true, top: 28 }),
      ruledList(
        [
          { label: "ანგარიში", html: esc(to) },
          { label: "დრო", html: esc(`${when} (თბილისის დროით)`) },
        ],
        "ka",
      ),
      panel(
        [
          paragraph(esc("თუ ეს თქვენ არ გაგიკეთებიათ, დაუყოვნებლივ აღადგინეთ პაროლი და შეცვალეთ ამ ელ-ფოსტის პაროლიც."), "ka", { top: 0 }),
          buttons([{ label: "პაროლის აღდგენა", href: resetPageUrl, variant: "primary" }], "ka", 20),
        ].join("\n"),
      ),
      paragraph(esc("თუ ეს თქვენ გააკეთეთ, არაფრის გაკეთება არ არის საჭირო."), "ka", { top: 24 }),
    ]),
    en: section("en", "Security", "Your password was changed", [
      paragraph(esc("The password of your MANI DEVELOPMENT admin account was changed. All devices have been signed out, so sign in again with the new password."), "en", { lead: true, top: 28 }),
      ruledList(
        [
          { label: "Account", html: esc(to) },
          { label: "Changed", html: esc(`${when} (Tbilisi time)`) },
        ],
        "en",
      ),
      panel(
        [
          paragraph(esc("If this wasn't you, reset the password now and change the password of this email account too."), "en", { top: 0 }),
          buttons([{ label: "Reset the password", href: resetPageUrl, variant: "primary" }], "en", 20),
        ].join("\n"),
      ),
      paragraph(esc("If it was you, there is nothing else to do."), "en", { top: 24 }),
    ]),
  });

  return { to, subject: "Your MANI DEVELOPMENT admin password was changed", text: georgian + SEPARATOR + english, html, images: brandImages() };
}

// ── Invitation ──────────────────────────────────────────────────────────────────────────────

/** An invitation to join the admin panel in a role. The link works once, for 7 days. */
export function inviteEmail({
  to,
  link,
  roleName,
  invitedBy,
  now = new Date(),
}: {
  to: string;
  link: string;
  roleName: string;
  invitedBy: string;
  now?: Date;
}): EmailMessage {
  const georgian = [
    "გამარჯობა,",
    `${invitedBy} გიწვევთ MANI DEVELOPMENT-ის ადმინისტრატორის პანელში როლით „${roleName}“. მოსაწვევის მისაღებად და პაროლის შესაქმნელად გახსენით ეს ბმული 7 დღის განმავლობაში:`,
    link,
    "თუ ამ მოსაწვევს არ ელოდით, უბრალოდ უგულებელყავით ეს წერილი.",
  ].join("\n\n");
  const english = [
    "Hello,",
    `${invitedBy} has invited you to the MANI DEVELOPMENT admin panel as "${roleName}". To accept and choose your password, open this link within 7 days:`,
    link,
    "If you weren't expecting this invitation, ignore this email.",
  ].join("\n\n");

  const html = adminEmail({
    to,
    title: "Your invitation to the MANI DEVELOPMENT admin panel",
    preheader: `${invitedBy} გიწვევთ როლით „${roleName}“. · ${invitedBy} invited you as "${roleName}".`,
    site: originOf(link),
    at: now,
    ka: section("ka", "მოსაწვევი", "გიწვევთ ადმინისტრატორის პანელში", [
      paragraph(`<strong class="ink" style="color:#010101;font-weight:700;">${esc(invitedBy)}</strong> ${esc("გიწვევთ MANI DEVELOPMENT-ის ადმინისტრატორის პანელში. მიიღეთ მოსაწვევი და შექმენით პაროლი 7 დღის განმავლობაში.")}`, "ka", { lead: true, top: 28 }),
      ruledList(
        [
          { label: "როლი", html: esc(roleName) },
          { label: "მოიწვია", html: esc(invitedBy) },
          { label: "ელ-ფოსტა", html: esc(to) },
          { label: "მოქმედებს", html: esc("7 დღე, ერთჯერადად") },
        ],
        "ka",
      ),
      buttons([{ label: "მოსაწვევის მიღება", href: link, variant: "primary" }], "ka"),
      paragraph(esc("თუ ამ მოსაწვევს არ ელოდით, უბრალოდ უგულებელყავით ეს წერილი."), "ka", { top: 28 }),
    ]),
    en: section("en", "Invitation", "You're invited to the admin panel", [
      paragraph(`<strong class="ink" style="color:#010101;font-weight:700;">${esc(invitedBy)}</strong> ${esc("has invited you to the MANI DEVELOPMENT admin panel. Accept the invitation and choose your password within 7 days.")}`, "en", { lead: true, top: 28 }),
      ruledList(
        [
          { label: "Role", html: esc(roleName) },
          { label: "Invited by", html: esc(invitedBy) },
          { label: "Email", html: esc(to) },
          { label: "Valid for", html: esc("7 days, once") },
        ],
        "en",
      ),
      buttons([{ label: "Accept the invitation", href: link, variant: "primary" }], "en"),
      paragraph(esc("If you weren't expecting this invitation, ignore this email."), "en", { top: 28 }),
    ]),
    fallbackLink: link,
    note: [
      `ეს წერილი გაიგზავნა ${to}-ზე, რადგან MANI DEVELOPMENT-ის გუნდის წევრმა ეს მისამართი ადმინისტრატორის პანელში მოიწვია.`,
      `This email was sent to ${to} because a member of the MANI DEVELOPMENT team invited this address to the admin panel.`,
    ],
  });

  return { to, subject: "Your invitation to the MANI DEVELOPMENT admin panel", text: georgian + SEPARATOR + english, html, images: brandImages() };
}
