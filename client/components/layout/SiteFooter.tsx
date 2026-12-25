"use client";

import { openConsentBanner } from "@/components/consent/ConsentBanner";
import { SiteFill, UiText, useSiteBox } from "@/components/site-edit/SiteEdit";
import type { Menus } from "@/lib/navigation";
import { useSiteSettings } from "./SiteSettings";

/**
 * Closes every public page (the design's footer): one quiet copyright line in the center, the
 * website's credit (GOA Software Development) on the right. The cookie
 * settings link joins it when analytics is on (the visitor must be able to change their choice).
 * Extra room at the bottom on phones keeps the floating buttons from covering it.
 * `menus`: kept for the layout's call; the design's footer has no links.
 */
export function SiteFooter({ analytics = false }: { menus?: Menus | null; analytics?: boolean }) {
  const box = useSiteBox();
  const s = useSiteSettings();
  return (
    // Three columns on wider screens: cookie settings left, copyright in the exact center, the
    // website's credit right. On phones they stack, centered.
    <footer {...box("box.footer")} className="grid grid-cols-1 items-center justify-items-center gap-y-2 px-[1.125rem] pt-[1.125rem] pb-24 text-center text-[0.75rem] text-[#2f2d29] min-[521px]:pb-[1.125rem] md:grid-cols-[1fr_auto_1fr] md:gap-x-6">
      <SiteFill k="box.footer" row layout="grid grid-cols-1 items-center justify-items-center gap-y-2 md:grid-cols-[1fr_auto_1fr] md:gap-x-6">
      <p className="md:col-start-2 md:row-start-1"><UiText id="common:footer.copyright" vars={{ company: s.companyName }} /></p>
      {/* Who made the website (GOA Software Development). */}
      <p className="text-[#2f2d29]/80 md:col-start-3 md:row-start-1 md:justify-self-end md:text-end"><UiText id="common:footer.credit" /></p>
      {analytics && (
        <button
          type="button"
          onClick={openConsentBanner}
          className="underline-offset-4 hover:text-[#12110f] hover:underline md:col-start-1 md:row-start-1 md:justify-self-start"
        >
          <UiText id="common:consent.settings" />
        </button>
      )}
      </SiteFill>
    </footer>
  );
}
