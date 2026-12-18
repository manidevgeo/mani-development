-- What a visitor sees after sending a review, editable in Admin › Reviews in each language.
-- Empty = the website's built-in text in that language.
ALTER TABLE "site_settings"
  ADD COLUMN "review_thanks_title_ka" VARCHAR(80) NOT NULL DEFAULT '',
  ADD COLUMN "review_thanks_title_en" VARCHAR(80) NOT NULL DEFAULT '',
  ADD COLUMN "review_thanks_title_ru" VARCHAR(80) NOT NULL DEFAULT '',
  ADD COLUMN "review_thanks_body_ka" VARCHAR(300) NOT NULL DEFAULT '',
  ADD COLUMN "review_thanks_body_en" VARCHAR(300) NOT NULL DEFAULT '',
  ADD COLUMN "review_thanks_body_ru" VARCHAR(300) NOT NULL DEFAULT '';
