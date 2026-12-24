"use client";

import { useState, type ReactNode } from "react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { useT } from "@/components/admin/i18n";
import type { SiteStore } from "@/lib/site-store";

/** Changing a photo that belongs to the website's lists or settings (a person's, a slide's, the logo). */
export function useSitePhoto(site: SiteStore): { choose: (key: string) => (() => void) | null; picker: ReactNode } {
  const t = useT();
  const [key, setKey] = useState<string | null>(null);
  const current = key ? site.image(key) : null;
  return {
    choose: (k) => (site.canImage(k) ? () => setKey(k) : null),
    picker: (
      <ImagePicker
        open={key !== null}
        onClose={() => setKey(null)}
        initial={current ? [current] : []}
        onSelect={([image]) => {
          if (key && image) site.setImage(key, image);
        }}
        title={key === "settings.logo" ? t("Choose the logo (light or gold, for the dark bar)") : t("Choose a photo")}
      />
    ),
  };
}
