-- The top menu opens pages (2026-12-23): "Services" goes to the Services page instead of Home's services
-- section, and the Contact page (now in the menu) takes the plain look of About and Services.

-- ── Top menu: the link to /#services becomes the Services page's own entry ──
-- A page has at most one entry per menu (the page editor relies on it), so the page's existing entry
-- (hidden since the redesign) takes over the link's place, label and visibility, and the link goes.
CREATE TEMP TABLE services_link AS
  SELECT "id", "label_ka", "label_en", "label_ru", "visible", "position" FROM "navigation_items"
  WHERE "location" = 'HEADER' AND "url" = '/#services' ORDER BY "position", "id" LIMIT 1;

INSERT INTO "navigation_items" ("id", "location", "label_ka", "label_en", "label_ru", "page_id", "new_tab", "visible", "position")
SELECT gen_random_uuid(), 'HEADER', l."label_ka", l."label_en", l."label_ru", p."id", false, l."visible", l."position"
FROM services_link l JOIN "pages" p ON p."system_key" = 'services'
WHERE NOT EXISTS (SELECT 1 FROM "navigation_items" n WHERE n."location" = 'HEADER' AND n."page_id" = p."id");

UPDATE "navigation_items" n
SET "label_ka" = l."label_ka", "label_en" = l."label_en", "label_ru" = l."label_ru",
  "visible" = l."visible" OR n."visible", "position" = l."position"
FROM services_link l
WHERE n."location" = 'HEADER' AND n."page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'services');
-- The footer's entry takes the same name (the page editor keeps one set of labels per page).
UPDATE "navigation_items" n SET "label_ka" = l."label_ka", "label_en" = l."label_en", "label_ru" = l."label_ru"
FROM services_link l
WHERE n."location" = 'FOOTER' AND n."page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'services');

DELETE FROM "navigation_items"
WHERE "location" = 'HEADER' AND "url" = '/#services' AND EXISTS (SELECT 1 FROM "pages" WHERE "system_key" = 'services');
UPDATE "navigation_items" n SET "position" = r."rank" - 1
FROM (SELECT "id", row_number() OVER (ORDER BY "position", "id") AS "rank" FROM "navigation_items" WHERE "location" = 'HEADER') r
WHERE n."id" = r."id";
DROP TABLE services_link;

-- ── Contact page: a plain title, one short line, and the line beside the request button ──
-- Only where the texts are still the original ones: an admin's own wording stays.
UPDATE "pages" SET
  "eyebrow_ka" = NULL, "eyebrow_en" = NULL, "eyebrow_ru" = NULL,
  "headline_ka" = 'კონტაქტი', "headline_en" = 'Contact', "headline_ru" = 'Контакты',
  "intro_ka" = 'დაგვირეკეთ, მოგვწერეთ ან გვესტუმრეთ. სიამოვნებით გიპასუხებთ ყველა კითხვაზე.',
  "intro_en" = 'Call us, write to us or visit us. We are happy to answer any question.',
  "intro_ru" = 'Позвоните, напишите или приезжайте к нам. Мы с радостью ответим на любой вопрос.',
  "updated_at" = now()
WHERE "system_key" = 'contact' AND "headline_ka" = 'მოგვიყევით, რას გეგმავთ';

UPDATE "content_blocks" SET "data" = "data" || '{"formTitleKa":"დაგვიტოვეთ ნომერი და ჩვენ დაგირეკავთ.","formTitleEn":"Leave your number and we will call you back.","formTitleRu":"Оставьте номер, и мы вам перезвоним."}'::jsonb
WHERE "type" = 'contact' AND "data"->>'formTitleKa' = 'მოგვწერეთ' AND "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'contact');
