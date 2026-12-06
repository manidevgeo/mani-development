-- The contact form becomes editable (Admin › Inquiries › Contact form). One row holds the whole form;
-- without it the website shows the default form (modules/inquiries/contact-form.ts).
CREATE TABLE "contact_form" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "fields" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contact_form_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "contact_form" ADD CONSTRAINT "contact_form_singleton" CHECK (id = 1);
ALTER TABLE "contact_form" ADD CONSTRAINT "contact_form_fields_array" CHECK (jsonb_typeof("fields") = 'array');

-- Answers to the fields admins add, kept with each message as the visitor saw them.
ALTER TABLE "inquiries" ADD COLUMN "answers" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_answers_array" CHECK (jsonb_typeof("answers") = 'array');
