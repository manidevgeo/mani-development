"use client";

import Link from "next/link";
import { useT } from "@/components/admin/i18n";
import { useApiData } from "@/hooks/useApiData";
import type { ContactCardSource } from "@/lib/contact-cards";
import { socialLinks, type PublicSettings } from "@/lib/public-types";

/** What Settings has for a contact card, so an empty text box doesn't look like an empty card. */
export function ContactSettingsValue({ source }: { source: Exclude<ContactCardSource, "custom"> }) {
  const t = useT();
  const { data } = useApiData<PublicSettings>("/api/public/settings?locale=ka");
  if (!data) return null;
  const value =
    source === "social"
      ? socialLinks(data)
          .filter((x) => x.href)
          .map((x) => x.name)
          .join(", ")
      : data[source];
  return (
    <p className="text-[0.85rem] text-muted sm:col-span-2">
      {value ? t("From Settings: {value}", { value }) : t("Settings has nothing for this card yet, so it is hidden until you write a text here or fill in Settings.")}{" "}
      <Link href="/admin/settings" className="underline underline-offset-4 hover:text-ink">
        {t("Open Settings")}
      </Link>
    </p>
  );
}
