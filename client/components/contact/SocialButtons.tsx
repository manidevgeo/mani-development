"use client";

import { useSiteSettings } from "@/components/layout/SiteSettings";
import { SiteIcon, useSiteBox } from "@/components/site-edit/SiteEdit";
import { useTranslation } from "@/i18n/client";
import { socialLinks } from "@/lib/public-types";

/**
 * The social profiles (Admin › Settings › Social links) as a row of round gold buttons: Home's contact
 * card and the Contact page. Only the profiles that have a link; while developing, the empty ones show
 * dimmed so the place can be judged. With none, nothing renders.
 */
export function SocialButtons({ className = "flex flex-wrap gap-2.5" }: { className?: string }) {
  const { t } = useTranslation("common");
  const box = useSiteBox();
  const socials = socialLinks(useSiteSettings()).filter((x) => x.href || process.env.NODE_ENV === "development");
  if (!socials.length) return null;
  return (
    <ul aria-label={t("footer.follow")} className={className}>
      {socials.map((x) => (
        <li key={x.network}>
          {x.href ? (
            <a href={x.href} target="_blank" rel="noopener noreferrer" title={x.name} aria-label={`${x.name} ${t("a11y.opensInNewTab")}`} className="fab" {...box("box.social-button")}>
              <SiteIcon k={`icon.${x.network}`} name={x.network} className="shrink-0 size-[1.3rem]" strokeWidth={1.75} />
            </a>
          ) : (
            <span title={`Not configured: set ${x.name} in Admin → Settings → Social links (hidden in production builds).`} className="fab opacity-40">
              <SiteIcon k={`icon.${x.network}`} name={x.network} className="shrink-0 size-[1.3rem]" strokeWidth={1.75} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
