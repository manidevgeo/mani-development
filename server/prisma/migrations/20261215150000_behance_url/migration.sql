-- A Behance link beside Facebook, Instagram and LinkedIn (Admin → Settings → Social links).
ALTER TABLE "site_settings" ADD COLUMN "behance_url" VARCHAR(300) NOT NULL DEFAULT '';

-- The company's Facebook page, unless an admin has already set one.
UPDATE "site_settings" SET "facebook_url" = 'https://www.facebook.com/manidevelopment1', "updated_at" = now()
WHERE "id" = 1 AND "facebook_url" = '';
