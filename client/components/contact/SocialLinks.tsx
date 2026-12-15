"use client";

import { SocialIcon } from "@/components/brand/SocialIcons";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import { socialLinks } from "@/lib/public-types";

/**
 * Facebook, Instagram, LinkedIn and Behance buttons from Admin → Settings → Social links, styled like
 * the contact channels beside them. A button appears only when its link is filled in; with none set,
 * nothing renders.
 */
export function SocialLinks({ className }: { className?: string }) {
  const { t } = useTranslation("common");
  const items = socialLinks(useSiteSettings()).filter((x): x is typeof x & { href: string } => x.href !== null);
  if (!items.length) return null;
  return (
    <div className={className}>
      <p className="t-meta mb-2 text-muted">{t("footer.follow")}</p>
      <ul className="flex flex-wrap gap-2" aria-label={t("footer.follow")}>
        {items.map((x) => (
          <li key={x.network}>
            <a
              href={x.href}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(
                "inline-flex h-10 items-center gap-2 rounded-sm border border-gold/60 px-3.5 text-[0.85rem] font-medium text-ink transition-colors",
                "hover:border-gold hover:bg-gold hover:text-[#1c1a16]",
              )}
            >
              <SocialIcon network={x.network} className="size-4" strokeWidth={1.6} />
              <span lang="en">{x.name}</span>
              <span className="sr-only"> {t("a11y.opensInNewTab")}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
