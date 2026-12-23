"use client";

import { SocialIcon } from "@/components/brand/SocialIcons";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { useTranslation } from "@/i18n/client";
import { socialLinks } from "@/lib/public-types";

/**
 * The social profiles (Admin › Settings › Social links) as a row of round gold buttons: Home's contact
 * card and the Contact page. Only the profiles that have a link; while developing, the empty ones show
 * dimmed so the place can be judged. With none, nothing renders.
 */
export function SocialButtons({ className = "flex flex-wrap gap-2.5" }: { className?: string }) {
  const { t } = useTranslation("common");
  const socials = socialLinks(useSiteSettings()).filter((x) => x.href || process.env.NODE_ENV === "development");
  if (!socials.length) return null;
  return (
    <ul aria-label={t("footer.follow")} className={className}>
      {socials.map((x) => (
        <li key={x.network}>
          {x.href ? (
            <a href={x.href} target="_blank" rel="noopener noreferrer" title={x.name} aria-label={`${x.name} ${t("a11y.opensInNewTab")}`} className="fab">
              <SocialIcon network={x.network} className="size-[1.3rem]" strokeWidth={1.75} />
            </a>
          ) : (
            <span title={`Not configured: set ${x.name} in Admin → Settings → Social links (hidden in production builds).`} className="fab opacity-40">
              <SocialIcon network={x.network} className="size-[1.3rem]" strokeWidth={1.75} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
