-- How the contact form behaves (Admin › Inquiries › Contact form › Settings): whether it takes
-- messages, who is told about them, whether visitors get a confirmation, and its own wording.
-- '{}' means every default (modules/inquiries/contact-form.ts, DEFAULT_SETTINGS).
ALTER TABLE "contact_form" ADD COLUMN "settings" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "contact_form" ADD CONSTRAINT "contact_form_settings_object" CHECK (jsonb_typeof("settings") = 'object');
