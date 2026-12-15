import { readFileSync } from "node:fs";
import type { InlineImage } from "../integrations/mailer.js";

/**
 * The MANI DEVELOPMENT email look (DESIGN.md, brand book v1.0), built for mail apps:
 * - Brand black header band with the official white logo, a white card on the off-white page,
 *   and the black footer band, like the website.
 * - Section name, regular-weight heading and an 80px gold rule (as PageIntro); ruled lists; square
 *   corners; the website's primary and outline buttons. Gold is text only on black.
 * - Responsive: 600px on desktop; on phones edge to edge, label/value rows stack and buttons fill the width.
 * - Dark mode follows the website's dark theme (Apple Mail, iOS, Outlook.com); Gmail keeps its own.
 * - Tables, inline styles and Outlook (Word engine) fallbacks, because mail apps are not browsers.
 *
 * Every value that may come from outside (visitor text, settings) must go through `esc`.
 */

export type Lang = "ka" | "en" | "ru";
export const asLang = (locale: string): Lang => (locale === "en" || locale === "ru" ? locale : "ka");

/** Colors from client/app/globals.css. Lines are solid equivalents of the CSS rgba lines (Outlook ignores rgba). */
export const COLOR = {
  black: "#010101",
  white: "#FFFFFF",
  gold: "#B5975B",
  paper: "#F2F1EC",
  paper2: "#E8E6DF",
  ink: "#010101",
  inkSoft: "#3B3B38",
  muted: "#5C5B56",
  line: "#E1E1E1",
  lineStrong: "#BDBDBD",
  nightInk: "#F2F1EC",
  nightMuted: "#9A9993",
  nightLine: "#262626",
} as const;

/**
 * Arial for Latin, Cyrillic and figures (brand book p.17). Arial has no Georgian letters, so those
 * fall through, glyph by glyph, to Noto Sans Georgian (the website's Georgian body face; Android,
 * Gmail, macOS), then Segoe UI (Windows), keeping Georgian sans-serif; Sylfaen is the brand book's
 * last resort. AR Archy can't be relied on in mail apps.
 */
const SANS = "Arial, Arimo, Helvetica, 'Noto Sans Georgian', 'BPG Arial', 'Segoe UI', Sylfaen, sans-serif";
export const fontFor = (_lang: Lang) => SANS;

export function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Escaped text whose line breaks are kept. */
export const escLines = (value: string) => esc(value.replace(/\r\n?/g, "\n").trim()).replace(/\n/g, "<br>");

/** `tel:` link for a phone number as people write it. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

// ── The logo ────────────────────────────────────────────────────────────────────────────────

/**
 * The official horizontal lockup in the brand gold, as in the website header (symbol + Latin name,
 * spaced as <Logo />), made from client/public/brand/*-gold.png: only cropped and scaled, never redrawn.
 * 371×96 px, shown at 139×36 (the website header's 2.25rem) so it is sharp on high-density screens. Sent inside the email, so it
 * shows even while the website is on localhost and when the mail app blocks remote images.
 */
const LOGO = { cid: "logo@manidevelopment.ge", width: 139, height: 36 };
let logoBytes: Buffer | undefined;

export function brandImages(): InlineImage[] {
  logoBytes ??= readFileSync(new URL("../../assets/email/logo-gold.png", import.meta.url));
  return [{ cid: LOGO.cid, filename: "mani-development.png", contentType: "image/png", content: logoBytes }];
}

// ── Building blocks (each returns HTML for the white card) ─────────────────────────────────

/** Section name above the heading (t-eyebrow: sentence case, muted). */
export function eyebrow(text: string, lang: Lang): string {
  const size = lang === "ka" ? 13 : 14;
  return `<p class="muted" style="margin:0;font-family:${fontFor(lang)};font-size:${size}px;line-height:1.4;font-weight:500;color:${COLOR.muted};">${esc(text)}</p>`;
}

/** Page heading (t-h1, regular weight) with the gold rule under it. `html` must already be escaped. */
export function heading(html: string, lang: Lang): string {
  const type =
    lang === "ka"
      ? "font-size:30px;line-height:1.18;letter-spacing:0.01em;"
      : "font-size:34px;line-height:1.1;letter-spacing:-0.02em;";
  return `<h1 class="h1 ink" style="margin:18px 0 0;font-family:${fontFor(lang)};font-weight:400;${type}color:${COLOR.ink};mso-line-height-rule:exactly;word-break:break-word;">${html}</h1>
${goldRule()}`;
}

/** rule-gold, 80px (w-20), 1px. */
export function goldRule(top = 28): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="80" style="width:80px;margin-top:${top}px;"><tr><td style="border-top:1px solid ${COLOR.gold};font-size:1px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table>`;
}

/** Body paragraph; `lead` is the larger opening one (t-lead). `html` must already be escaped. */
export function paragraph(html: string, lang: Lang, options: { lead?: boolean; top?: number } = {}): string {
  const { lead = false, top = 20 } = options;
  const size = lead ? (lang === "ka" ? 17 : 18) : lang === "ka" ? 15 : 16;
  const leading = lang === "ka" ? 1.75 : 1.65;
  return `<p class="${lead ? "lead " : ""}ink-soft" style="margin:${top}px 0 0;font-family:${fontFor(lang)};font-size:${size}px;line-height:${leading};color:${COLOR.inkSoft};">${html}</p>`;
}

/** Small section title inside the card (t-h3 scale). */
export function subheading(text: string, lang: Lang, top = 44): string {
  const type = lang === "ka" ? "font-weight:400;font-size:19px;line-height:1.3;letter-spacing:0.015em;" : "font-weight:700;font-size:18px;line-height:1.3;letter-spacing:-0.01em;";
  return `<h2 class="ink" style="margin:${top}px 0 0;font-family:${fontFor(lang)};${type}color:${COLOR.ink};">${esc(text)}</h2>`;
}

/** An underlined link in running text (TextLink: gold underline). */
export function textLink(label: string, href: string, lang: Lang): string {
  return `<a class="link" href="${esc(href)}" style="font-family:${fontFor(lang)};color:${COLOR.ink};text-decoration:underline;text-decoration-color:${COLOR.gold};text-underline-offset:4px;">${esc(label)}</a>`;
}

type Button = { label: string; href: string; variant: "primary" | "outline" };

/**
 * One or two buttons (Button.tsx: primary = black, outline = hairline), 44px tall, side by side
 * on desktop and full width, stacked, on phones. The <i> spacers give Outlook on Windows the padding
 * it ignores on links (Mark Robbins' technique).
 */
export function buttons(list: Button[], lang: Lang, top = 36): string {
  const cells = list
    .map((button, index) => {
      const primary = button.variant === "primary";
      const colors = primary
        ? `background:${COLOR.black};color:${COLOR.nightInk};border:1px solid ${COLOR.black};`
        : `background:transparent;color:${COLOR.ink};border:1px solid ${COLOR.lineStrong};`;
      const gap = index > 0 ? ` class="stack btn-cell btn-gap" style="padding-left:12px;"` : ` class="stack btn-cell"`;
      return `<td${gap} valign="top"><a class="btn btn-${button.variant}" href="${esc(button.href)}" style="${colors}display:inline-block;font-family:${fontFor(lang)};font-size:15px;font-weight:500;line-height:16px;letter-spacing:0.01em;padding:13px 24px;text-align:center;text-decoration:none;mso-padding-alt:0;"><!--[if mso]><i style="mso-font-width:150%;mso-text-raise:21pt;" hidden>&#8195;</i><span style="mso-text-raise:10.5pt;"><![endif]-->${esc(button.label)}<!--[if mso]></span><i style="mso-font-width:150%;" hidden>&#8195;&#8203;</i><![endif]--></a></td>`;
    })
    .join("");
  return `<table role="presentation" class="btn-row" cellpadding="0" cellspacing="0" border="0" style="margin-top:${top}px;"><tr>${cells}</tr></table>`;
}

/** Ruled label/value list (the contact details on the website). Values must already be escaped. */
export function ruledList(rows: { label: string; html: string }[], lang: Lang, top = 28): string {
  const body = rows
    .map(
      (row) => `<tr>
<td class="stack row-label line muted" width="132" valign="top" style="width:132px;padding:14px 16px 14px 0;border-bottom:1px solid ${COLOR.line};font-family:${fontFor(lang)};font-size:14px;line-height:1.5;color:${COLOR.muted};">${esc(row.label)}</td>
<td class="stack row-value line ink" valign="top" style="padding:14px 0;border-bottom:1px solid ${COLOR.line};font-family:${fontFor(lang)};font-size:15px;line-height:1.5;color:${COLOR.ink};word-break:break-word;">${row.html}</td>
</tr>`,
    )
    .join("");
  return `<table role="presentation" class="line" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${top}px;border-top:1px solid ${COLOR.line};">${body}</table>`;
}

/** Numbered steps (01, 02 …: only for a real sequence, DESIGN.md), with gold Arial Bold figures. */
export function steps(list: { title: string; text: string }[], lang: Lang, top = 20): string {
  const body = list
    .map(
      (step, index) => `<tr>
<td class="line" width="64" valign="top" style="width:64px;padding:20px 0;border-bottom:1px solid ${COLOR.line};font-family:Arial, Arimo, Helvetica, sans-serif;font-weight:700;font-size:32px;line-height:1;letter-spacing:-0.03em;color:${COLOR.gold};">${String(index + 1).padStart(2, "0")}</td>
<td class="line" valign="top" style="padding:20px 0;border-bottom:1px solid ${COLOR.line};">
<p class="ink" style="margin:0;font-family:${fontFor(lang)};font-size:16px;line-height:1.4;font-weight:${lang === "ka" ? 400 : 700};color:${COLOR.ink};">${esc(step.title)}</p>
<p class="ink-soft" style="margin:6px 0 0;font-family:${fontFor(lang)};font-size:15px;line-height:1.6;color:${COLOR.inkSoft};">${esc(step.text)}</p>
</td>
</tr>`,
    )
    .join("");
  return `<table role="presentation" class="line" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${top}px;border-top:1px solid ${COLOR.line};">${body}</table>`;
}

/** A quoted block of the visitor's own words: stone background with a gold line. `html` must be escaped. */
export function quote(html: string, lang: Lang, top = 16): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${top}px;"><tr>
<td class="quote ink" style="background:${COLOR.paper};border-left:2px solid ${COLOR.gold};padding:24px 28px;font-family:${fontFor(lang)};font-size:15px;line-height:1.7;color:${COLOR.ink};word-break:break-word;">${html}</td>
</tr></table>`;
}

/** A thin rule between the Georgian and the English version of the same email. */
export function languageDivider(top = 56): string {
  return `<table role="presentation" class="line" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${top}px;border-top:1px solid ${COLOR.line};"><tr><td style="padding-top:40px;font-size:1px;line-height:1px;">&nbsp;</td></tr></table>`;
}

/** For when a button can't be pressed: the same address as text, broken anywhere so it never widens the email. */
export function linkFallback(label: string, href: string, lang: Lang, top = 28): string {
  return `<p class="muted" style="margin:${top}px 0 0;font-family:${fontFor(lang)};font-size:13px;line-height:1.6;color:${COLOR.muted};">${esc(label)}<br><a class="link" href="${esc(href)}" style="color:${COLOR.ink};text-decoration:underline;text-decoration-color:${COLOR.gold};text-underline-offset:3px;word-break:break-all;">${esc(href)}</a></p>`;
}

/** A highlighted block (stone background, gold line) holding other building blocks, e.g. a warning with its button. */
export function panel(html: string, top = 32): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${top}px;"><tr>
<td class="quote panel" style="background:${COLOR.paper};border-left:2px solid ${COLOR.gold};padding:28px 28px 32px;">${html}</td>
</tr></table>`;
}

// ── The footer band ─────────────────────────────────────────────────────────────────────────

/** Text for the black footer band. All parts are plain text except `links` (already built). */
export function footerBand(input: { lang: Lang; slogan: string; about?: string; lines: string[]; links?: { label: string; href: string }[]; legal: string }): string {
  const { lang } = input;
  const font = fontFor(lang);
  const links = (input.links ?? [])
    .map((link) => `<a href="${esc(link.href)}" style="color:${COLOR.nightInk};text-decoration:underline;text-decoration-color:${COLOR.gold};text-underline-offset:3px;">${esc(link.label)}</a>`)
    .join(`<span style="color:${COLOR.nightMuted};">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`);
  return `<p style="margin:0;font-family:${font};font-size:15px;line-height:1.4;color:${COLOR.gold};">${esc(input.slogan)}</p>
${input.about ? `<p style="margin:10px 0 0;font-family:${font};font-size:14px;line-height:1.65;color:${COLOR.nightMuted};">${esc(input.about)}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:24px;border-top:1px solid ${COLOR.nightLine};"><tr><td style="padding-top:20px;font-family:${font};font-size:13px;line-height:1.7;color:${COLOR.nightMuted};">
${[
  input.lines.length ? input.lines.map((line) => esc(line)).join("<br>") : "",
  links ? `<p style="margin:${input.lines.length ? 10 : 0}px 0 0;">${links}</p>` : "",
  `<p style="margin:14px 0 0;">${esc(input.legal)}</p>`,
]
  .filter(Boolean)
  .join("\n")}
</td></tr></table>`;
}

// ── The page ────────────────────────────────────────────────────────────────────────────────

const DARK = `
.bg-paper{background:${COLOR.black}!important}
.bg-card{background:#161616!important}
.ink{color:${COLOR.nightInk}!important}
.ink-soft{color:#CFCDC6!important}
.muted{color:${COLOR.nightMuted}!important}
.line{border-color:#2B2B2A!important}
.quote{background:#111111!important;color:${COLOR.nightInk}!important}
.link{color:${COLOR.nightInk}!important}
.btn-primary{background:${COLOR.nightInk}!important;border-color:${COLOR.nightInk}!important;color:${COLOR.black}!important}
.btn-outline{border-color:#5A5A58!important;color:${COLOR.nightInk}!important}
.note{color:${COLOR.nightMuted}!important}`;

/** Prefixes every selector of a rule list (Outlook.com marks dark mode with [data-ogsc]). */
const scoped = (css: string, prefix: string) => css.replace(/^\./gm, `${prefix} .`);

export function layout(input: {
  lang: Lang;
  /** The document title (some apps show it). */
  title: string;
  /** The preview line inbox lists show after the subject. */
  preheader: string;
  homeUrl: string;
  companyName: string;
  /** HTML for the white card. */
  body: string;
  /** HTML for the black footer band. */
  footer: string;
  /** Small print under the email, plain text; several lines for several languages. */
  note?: string | string[];
}): string {
  const { lang } = input;
  // Keeps the inbox preview to the preheader instead of running on into the email's text.
  const previewFiller = "&#8199;&#65279;&#847; ".repeat(60);
  return `<!DOCTYPE html>
<html lang="${lang}" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(input.title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
html,body{margin:0!important;padding:0!important;width:100%!important}
body{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;text-size-adjust:100%}
table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font:inherit!important}
#MessageViewBody a{color:inherit;text-decoration:none;font:inherit}
u + .body .gmail-fix a{color:inherit}
.btn-primary:hover{background:${COLOR.gold}!important;border-color:${COLOR.gold}!important;color:${COLOR.black}!important}
.btn-outline:hover{background:${COLOR.black}!important;border-color:${COLOR.black}!important;color:${COLOR.nightInk}!important}
@media screen and (max-width:620px){
.outer{padding:0!important}
.px{padding-left:24px!important;padding-right:24px!important}
.card{padding-top:40px!important;padding-bottom:44px!important}
.h1{font-size:28px!important;line-height:1.15!important}
.lead{font-size:17px!important}
.stack{display:block!important;width:100%!important;box-sizing:border-box}
.row-label{padding:14px 0 2px!important;border-bottom:0!important}
.row-value{padding:0 0 14px!important}
.btn-row{width:100%!important}
.btn-gap{padding-left:0!important;padding-top:12px!important}
.btn{display:block!important}
.note{padding:20px 24px 32px!important}
.panel{padding:24px 20px 28px!important}
}
@media (prefers-color-scheme:dark){${DARK}}
${scoped(DARK, "[data-ogsc]")}
</style>
</head>
<body class="body bg-paper" style="margin:0;padding:0;background:${COLOR.paper};">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;opacity:0;color:transparent;">${esc(input.preheader)}${previewFiller}</div>
<table role="presentation" class="bg-paper" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${COLOR.paper}" style="background:${COLOR.paper};">
<tr><td class="outer" align="center" style="padding:40px 16px;">
<!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" align="center"><tr><td><![endif]-->
<div class="gmail-fix" style="max-width:600px;margin:0 auto;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td class="px" bgcolor="${COLOR.black}" style="background:${COLOR.black};padding:28px 44px;">
<a href="${esc(input.homeUrl)}" style="display:inline-block;text-decoration:none;"><img src="cid:${LOGO.cid}" width="${LOGO.width}" height="${LOGO.height}" alt="${esc(input.companyName)}" style="display:block;width:${LOGO.width}px;height:${LOGO.height}px;font-family:Arial, sans-serif;font-size:16px;letter-spacing:0.2em;color:${COLOR.nightInk};"></a>
</td></tr>
<tr><td class="bg-card px card" bgcolor="${COLOR.white}" style="background:${COLOR.white};padding:52px 44px 56px;">
${input.body}
</td></tr>
<tr><td class="px" bgcolor="${COLOR.black}" style="background:${COLOR.black};padding:36px 44px 40px;">
${input.footer}
</td></tr>
</table>
${input.note ? `<p class="note" style="margin:0;padding:24px 44px 0;font-family:${fontFor(lang)};font-size:12px;line-height:1.6;color:${COLOR.muted};text-align:left;">${(Array.isArray(input.note) ? input.note : [input.note]).map(esc).join("<br>")}</p>` : ""}
</div>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}
