-- The request form ("Request a call") becomes editable (Admin › Inquiries › Request form), and who
-- is emailed about what moves to Admin › Email notifications. One row each; without it the defaults
-- apply (modules/inquiries/request-form.ts, modules/notifications/email-routing.ts).
CREATE TABLE "request_form" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "fields" JSONB NOT NULL DEFAULT '[]',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "request_form_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "request_form" ADD CONSTRAINT "request_form_singleton" CHECK (id = 1);
ALTER TABLE "request_form" ADD CONSTRAINT "request_form_fields_array" CHECK (jsonb_typeof("fields") = 'array');
ALTER TABLE "request_form" ADD CONSTRAINT "request_form_settings_object" CHECK (jsonb_typeof("settings") = 'object');

CREATE TABLE "email_routing" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_routing_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "email_routing" ADD CONSTRAINT "email_routing_singleton" CHECK (id = 1);
ALTER TABLE "email_routing" ADD CONSTRAINT "email_routing_settings_object" CHECK (jsonb_typeof("settings") = 'object');

-- Call requests were paused with the contact form: a paused contact form keeps them paused.
INSERT INTO "request_form" ("id", "settings", "updated_at")
SELECT 1, jsonb_build_object('accepting', false), now()
FROM "contact_form"
WHERE "id" = 1 AND "settings"->'accepting' = 'false'::jsonb;

-- The contact form's recipients got every call request instead of the company inbox: they keep
-- getting them, and the company inbox stays off as before.
INSERT INTO "email_routing" ("id", "settings", "updated_at")
SELECT 1,
       jsonb_build_object(
         'companyEvents', '[]'::jsonb,
         'recipients', (
           SELECT jsonb_agg(jsonb_build_object('email', lower(e), 'events', jsonb_build_array('call_request')))
           FROM (SELECT DISTINCT lower(value) AS e FROM jsonb_array_elements_text(cf."settings"->'notifyEmails')) AS emails
         )
       ),
       now()
FROM "contact_form" cf
WHERE cf."id" = 1
  AND jsonb_typeof(cf."settings"->'notifyEmails') = 'array'
  AND jsonb_array_length(cf."settings"->'notifyEmails') > 0;
