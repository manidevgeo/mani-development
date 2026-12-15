-- The company's Facebook, Instagram and LinkedIn pages (Admin → Settings → Social links), given by
-- the client on 2026-12-15, without the share-tracking parameters. A link an admin has already set
-- is kept; Facebook replaces the profile address 20261215150000_behance_url filled in.
UPDATE "site_settings" SET "facebook_url" = 'https://www.facebook.com/share/1ChPSCBWkk/', "updated_at" = now()
WHERE "id" = 1 AND "facebook_url" IN ('', 'https://www.facebook.com/manidevelopment1');
UPDATE "site_settings" SET "instagram_url" = 'https://www.instagram.com/mani.development/', "updated_at" = now()
WHERE "id" = 1 AND "instagram_url" = '';
UPDATE "site_settings" SET "linkedin_url" = 'https://www.linkedin.com/company/mani-development/', "updated_at" = now()
WHERE "id" = 1 AND "linkedin_url" = '';
