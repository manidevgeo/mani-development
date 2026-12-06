/**
 * Writes the designed emails, filled with sample content, as HTML files to open in a browser:
 *   npm run emails:preview                  (to <system temp>/mani-emails-preview)
 *   npm run emails:preview -- some/folder
 * Nothing is sent and the database is not used.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { htmlPreview } from "../src/integrations/mailer.js";
import { inviteEmail, passwordChangedEmail, passwordResetEmail } from "../src/modules/auth/emails.js";
import { type CompanyDetails, inquiryAcknowledgement, inquiryNotification } from "../src/modules/inquiries/emails.js";

const folder = resolve(process.argv[2] ?? join(tmpdir(), "mani-emails-preview"));
const site = "https://manidevelopment.ge";

const company: CompanyDetails = {
  companyName: "MANI DEVELOPMENT",
  email: "info@manidevelopment.ge",
  phone: "+995 32 200 14 14",
  addressKa: "ილია ჭავჭავაძის გამზ. 37მ, მე-5 სართული, Terminal, თბილისი",
  addressEn: "37m Ilia Chavchavadze Ave, 5th floor, Terminal, Tbilisi",
  addressRu: "просп. Ильи Чавчавадзе, 37м, 5-й этаж, Terminal, Тбилиси",
  hoursKa: "ორშ–პარ, 09:00–18:00",
  hoursEn: "Mon–Fri, 09:00–18:00",
  hoursRu: "Пн–Пт, 09:00–18:00",
  instagramUrl: "https://instagram.com/",
  linkedinUrl: "",
  facebookUrl: "https://facebook.com/",
};

const inquiry = {
  id: "01a24106-1f0a-734c-886c-9760a0294581",
  name: "Natia Gogoladze",
  email: "natia.gogoladze@example.com",
  phone: "+995 555 21 44 10",
  subject: "Family house in Tskneti",
  message:
    "Hello,\n\nWe own a 900 m² plot in Tskneti and would like to build a two-storey family house, about 220 m², with a garage and a terrace facing the valley.\n\nCould we arrange a site visit next week? Afternoons work best for us.\n\nThank you,\nNatia",
  createdAt: new Date("2026-12-04T12:27:29Z"),
};

const emails = {
  "inquiry-notification": inquiryNotification(inquiry, company.email, site, { locale: "ka", company }),
  "inquiry-acknowledgement-ka": inquiryAcknowledgement(inquiry.email, "ka", company, site),
  "inquiry-acknowledgement-en": inquiryAcknowledgement(inquiry.email, "en", company, site),
  "inquiry-acknowledgement-ru": inquiryAcknowledgement(inquiry.email, "ru", company, site),
  "password-reset": passwordResetEmail({ to: "dev@manidevelopment.ge", link: `${site}/admin/reset-password#token=Xq3v9JtM2pWc8LrA5sYdK1nE7hGbF4uZ0oTiR6wQ` }),
  "password-changed": passwordChangedEmail({ to: "dev@manidevelopment.ge", at: inquiry.createdAt, resetPageUrl: `${site}/admin/forgot-password` }),
  invite: inviteEmail({
    to: "giorgi.beridze@example.com",
    link: `${site}/admin/accept-invite#token=Pb7Rk2Vn9QsLx4Hd8TmW3cYf6JgA1eNuZ5oKiS0q`,
    roleName: "Editor",
    invitedBy: "Nino Kapanadze",
  }),
};

mkdirSync(folder, { recursive: true });
for (const [name, message] of Object.entries(emails)) {
  const file = join(folder, `${name}.html`);
  writeFileSync(file, htmlPreview(message)!);
  console.log(`${message.subject}\n  ${file}`);
}
