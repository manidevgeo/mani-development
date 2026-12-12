-- A service no longer needs an image: the cards draw a gold icon.
ALTER TABLE "services" ALTER COLUMN "image_id" DROP NOT NULL;
