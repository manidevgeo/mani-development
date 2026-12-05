import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Logger } from "pino";
import type { Config } from "../config/env.js";
import { createSmtpMailer } from "./smtp-mailer.js";

/**
 * Sending email: Gmail SMTP in staging and production (smtp-mailer.ts), printed to the terminal
 * in development, or only logged when no transport is set (docs/INTEGRATIONS.md §3).
 * Emails are plain text, so no HTML escaping is needed.
 */
/** An image shipped inside the email and shown with `<img src="cid:…">` (the logo). */
export type InlineImage = { cid: string; filename: string; contentType: string; content: Buffer };

/**
 * `text` is always sent; `html` (with its `images`) is the designed version mail apps show when
 * they can. `replyTo` lets the company answer an inquiry straight to the visitor.
 */
export type EmailMessage = { to: string; subject: string; text: string; html?: string; images?: InlineImage[]; replyTo?: string };

/** The HTML version with its images embedded, so it can be opened as a file (development previews). */
export function htmlPreview(message: EmailMessage): string | null {
  if (!message.html) return null;
  return (message.images ?? []).reduce(
    (html, image) => html.split(`cid:${image.cid}`).join(`data:${image.contentType};base64,${image.content.toString("base64")}`),
    message.html,
  );
}

export type Mailer = { send(message: EmailMessage): Promise<void> };

/** A CR or LF in a header value would let someone add headers such as Bcc (SECURITY_PLAN §6). */
function assertSafeHeaders({ to, subject, replyTo }: EmailMessage) {
  if ([to, subject, replyTo ?? ""].some((value) => /[\r\n]/.test(value))) {
    throw new Error("Email header contains a line break");
  }
}

/**
 * Prints the full email, reset links included. Allowed in development only (enforced by config).
 * `saveHtml`, when given, stores the designed version and returns where, so it can be opened in a browser.
 */
export function createConsoleMailer(print: (text: string) => void = console.log, saveHtml?: (html: string) => string): Mailer {
  return {
    async send(message) {
      assertSafeHeaders(message);
      const preview = saveHtml ? htmlPreview(message) : null;
      const where = preview ? `\nDesigned version: ${saveHtml!(preview)}` : "";
      print(`\n──── email (development) ────\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}${where}\n─────────────────────────────\n`);
    },
  };
}

/** Development: writes each designed email to the system temp folder. */
function saveToTempFolder(html: string): string {
  const folder = join(tmpdir(), "mani-emails");
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}.html`);
  writeFileSync(file, html);
  return file;
}

/** Logs that an email would be sent, without its body (which may hold a reset link). */
export function createDisabledMailer(logger: Logger): Mailer {
  return {
    async send(message) {
      assertSafeHeaders(message);
      // Not the subject: for an inquiry it holds what the visitor typed.
      logger.warn({ to: message.to }, "email not sent: no mail transport configured");
    },
  };
}

export type FakeMailer = Mailer & { sent: EmailMessage[]; failNext(error: Error): void };

/** In-memory mailer for tests. */
export function createFakeMailer(): FakeMailer {
  const sent: EmailMessage[] = [];
  let failure: Error | undefined;
  return {
    sent,
    failNext(error) {
      failure = error;
    },
    async send(message) {
      assertSafeHeaders(message);
      if (failure) {
        const error = failure;
        failure = undefined;
        throw error;
      }
      sent.push(message);
    },
  };
}

/** The transport named by MAIL_TRANSPORT (docs/INTEGRATIONS.md §3). */
export function createMailer(config: Pick<Config, "mailTransport" | "smtp">, logger: Logger): Mailer {
  if (config.mailTransport === "smtp" && config.smtp) return createSmtpMailer(config.smtp);
  return config.mailTransport === "console" ? createConsoleMailer(console.log, saveToTempFolder) : createDisabledMailer(logger);
}
