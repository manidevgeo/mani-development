-- Which approved reviews the home page shows, picked in Admin › Reviews (at most 5).
ALTER TABLE "reviews" ADD COLUMN "on_home" BOOLEAN NOT NULL DEFAULT false;

-- Until now the home page showed the newest approved reviews: keep its five newest there.
UPDATE "reviews" SET "on_home" = true
WHERE "id" IN (
  SELECT "id" FROM "reviews" WHERE "status" = 'approved' ORDER BY "created_at" DESC, "id" DESC LIMIT 5
);
