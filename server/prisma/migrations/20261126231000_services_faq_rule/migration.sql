-- The Services FAQ draws its own rule (content width); the section-wide top rule doubled it.
UPDATE "content_blocks" SET "data" = jsonb_set("data", '{style,lines}', '"none"')
WHERE "type" = 'faq' AND "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'services');
