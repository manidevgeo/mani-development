-- The website's fixed texts reworded by the admin, and the look of single texts and containers
-- outside the pages' own sections. One row; empty = the website's own wording and design.
CREATE TABLE "site_look" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "texts" JSONB NOT NULL DEFAULT '{}',
    "styles" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "site_look_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "site_look_singleton" CHECK ("id" = 1)
);

INSERT INTO "site_look" ("id", "updated_at") VALUES (1, now());
