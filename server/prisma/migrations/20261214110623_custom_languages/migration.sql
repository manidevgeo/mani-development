-- Languages the admin adds (Admin › Languages): each overlays translations on a built-in language.
-- CreateTable
CREATE TABLE "site_languages" (
    "code" VARCHAR(3) NOT NULL,
    "native_name" VARCHAR(40) NOT NULL,
    "short_label" VARCHAR(4) NOT NULL,
    "base_locale" VARCHAR(2) NOT NULL DEFAULT 'en',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "ui_strings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "site_languages_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "content_translations" (
    "id" UUID NOT NULL,
    "language_code" VARCHAR(3) NOT NULL,
    "source" TEXT NOT NULL,
    "source_hash" CHAR(64) NOT NULL,
    "text" TEXT,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "content_translations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_translations_language_code_source_hash_key" ON "content_translations"("language_code", "source_hash");

-- AddForeignKey
ALTER TABLE "content_translations" ADD CONSTRAINT "content_translations_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "site_languages"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- Integrity rules Prisma can't express.
ALTER TABLE "site_languages" ADD CONSTRAINT "site_languages_code_check" CHECK ("code" ~ '^[a-z]{2,3}$' AND "code" NOT IN ('ka', 'en', 'ru'));
ALTER TABLE "site_languages" ADD CONSTRAINT "site_languages_base_locale_check" CHECK ("base_locale" IN ('ka', 'en', 'ru'));
