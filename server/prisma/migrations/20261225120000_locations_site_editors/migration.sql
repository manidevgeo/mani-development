-- More than one office on the map, and roles that work only on the website ("Edit page").
ALTER TABLE "site_settings" ADD COLUMN "locations" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "admin_roles" ADD COLUMN "site_only" BOOLEAN NOT NULL DEFAULT false;

-- Roles whose only right is to edit pages become such roles.
UPDATE "admin_roles" SET "site_only" = true
WHERE NOT "is_owner"
  AND "permissions"->>'pages' = 'edit'
  AND NOT EXISTS (SELECT 1 FROM jsonb_each_text("permissions") AS p(area, level) WHERE p.area <> 'pages' AND p.level <> 'none');
