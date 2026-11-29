-- CreateEnum
CREATE TYPE "page_version_kind" AS ENUM ('start', 'save');

-- CreateTable
CREATE TABLE "page_versions" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" "page_version_kind" NOT NULL,
    "content" JSONB NOT NULL,
    "author_id" UUID,
    "author_name" VARCHAR(100),
    "restored_from" VARCHAR(10),
    "restored_from_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_versions_author_id_idx" ON "page_versions"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_versions_page_id_seq_key" ON "page_versions"("page_id", "seq");

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Integrity rules Prisma can't express (docs/DATABASE_DESIGN.md §3.13).
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_seq_check" CHECK ("seq" >= 1);
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_restored_from_check"
  CHECK ("restored_from" IS NULL OR "restored_from" IN ('version', 'original', 'earlier'));
-- The source entry's time is kept exactly for restores from a listed version.
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_restored_from_at_check"
  CHECK (("restored_from" IS NOT DISTINCT FROM 'version') = ("restored_from_at" IS NOT NULL));
-- Restore labels only belong on saves.
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_restore_on_save_check"
  CHECK ("restored_from" IS NULL OR "kind" = 'save');
