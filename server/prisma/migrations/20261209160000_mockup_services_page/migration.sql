-- Website redesign (2026-12-09), part 2: the Services page in the design's words. Its title and line are
-- the design's services heading, and the search description of Services and About is the design's
-- text; the Services page's sections are the services list alone (the steps, standards and
-- questions sections described the previous services). Take a database backup before deploying.
UPDATE "pages" SET "title_ka" = 'ჩვენი სერვისები', "headline_ka" = 'ჩვენი სერვისები', "eyebrow_ka" = NULL, "intro_ka" = 'გთავაზობთ სრულ სამშენებლო ციკლს — იდეიდან საბოლოო შედეგამდე', "title_en" = 'Our services', "headline_en" = 'Our services', "eyebrow_en" = NULL, "intro_en" = 'A complete construction cycle, from idea to finished result', "title_ru" = 'Наши услуги', "headline_ru" = 'Наши услуги', "eyebrow_ru" = NULL, "intro_ru" = 'Предлагаем полный строительный цикл — от идеи до готового результата', "updated_at" = now() WHERE "system_key" = 'services';
UPDATE "pages" SET "seo_title_ka" = 'სერვისები', "seo_title_en" = 'Services', "seo_title_ru" = 'Услуги', "seo_description_ka" = 'გთავაზობთ სრულ სამშენებლო ციკლს — იდეიდან საბოლოო შედეგამდე', "seo_description_en" = 'A complete construction cycle, from idea to finished result', "seo_description_ru" = 'Предлагаем полный строительный цикл — от идеи до готового результата' WHERE "system_key" = 'services';
UPDATE "pages" SET "seo_title_ka" = 'ჩვენს შესახებ', "seo_title_en" = 'About', "seo_title_ru" = 'О нас' WHERE "system_key" = 'about';
UPDATE "pages" SET "seo_description_ka" = 'MANI არის სამშენებლო და განვითარების კომპანია: არქიტექტურა, მშენებლობა და სრული სამშენებლო მომსახურება ერთ სივრცეში.', "seo_description_en" = 'MANI is a construction and development company: architecture, building and full services in one place.', "seo_description_ru" = 'MANI — строительная и девелоперская компания: архитектура, строительство и полный комплекс услуг в одном месте.' WHERE "system_key" = 'about';
DELETE FROM "content_blocks" WHERE "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'services') AND "type" <> 'services-list';
INSERT INTO "content_blocks" ("id", "page_id", "position", "type", "data")
SELECT gen_random_uuid(), p."id", 0, 'services-list', '{"style":{"padding":"none"}}'::jsonb FROM "pages" p
WHERE p."system_key" = 'services' AND NOT EXISTS (SELECT 1 FROM "content_blocks" b WHERE b."page_id" = p."id" AND b."type" = 'services-list');
UPDATE "content_blocks" SET "position" = 0 WHERE "page_id" = (SELECT "id" FROM "pages" WHERE "system_key" = 'services');
