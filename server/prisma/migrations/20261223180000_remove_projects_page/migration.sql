-- The website has no Projects page any more (2026-12-23). The page's sections, history and menu
-- entries go with it (ON DELETE CASCADE). The projects themselves (table "projects") are kept.
DELETE FROM "pages" WHERE "system_key" = 'projects';

-- Menu links typed by hand to the page or to one project.
DELETE FROM "navigation_items" WHERE "url" = '/projects' OR "url" LIKE '/projects/%' OR "url" LIKE '/projects?%' OR "url" LIKE '/projects#%';

-- Menu positions stay 0, 1, 2… in each menu.
UPDATE "navigation_items" n SET "position" = r."rank" - 1
FROM (SELECT "id", row_number() OVER (PARTITION BY "location" ORDER BY "position", "id") AS "rank" FROM "navigation_items") r
WHERE n."id" = r."id" AND n."position" <> r."rank" - 1;
