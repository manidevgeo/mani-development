-- The company's Messenger profile is m.me/manidevelopment1, not m.me/manidevelopment (seeded by
-- 20261209150000_mockup_redesign_content). Only the seeded value is replaced, so a username an
-- admin has set in Admin → Settings is kept.
UPDATE "site_settings" SET "messenger_username" = 'manidevelopment1', "updated_at" = now()
WHERE "id" = 1 AND "messenger_username" = 'manidevelopment';
