-- The logo controls (Admin › Settings › Logo): the client's own logo files and the logo's size.
ALTER TABLE "site_settings" ADD COLUMN "logo_on_light_id" UUID,
ADD COLUMN "logo_on_dark_id" UUID,
ADD COLUMN "header_logo_scale" SMALLINT NOT NULL DEFAULT 100,
ADD COLUMN "footer_logo_scale" SMALLINT NOT NULL DEFAULT 100;

-- Percentages of the standard size: small enough to stay legible, large enough to fit the header.
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_scale_range"
  CHECK ("header_logo_scale" BETWEEN 60 AND 150 AND "footer_logo_scale" BETWEEN 60 AND 150);

-- CreateIndex
CREATE INDEX "site_settings_logo_on_light_id_idx" ON "site_settings"("logo_on_light_id");

-- CreateIndex
CREATE INDEX "site_settings_logo_on_dark_id_idx" ON "site_settings"("logo_on_dark_id");

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_on_light_id_fkey" FOREIGN KEY ("logo_on_light_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_on_dark_id_fkey" FOREIGN KEY ("logo_on_dark_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
