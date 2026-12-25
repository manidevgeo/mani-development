import type { Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { CloudflareAnalytics } from "@/components/analytics/CloudflareAnalytics";
import { TagManager } from "@/components/analytics/TagManager";
import { ConsentBanner } from "@/components/consent/ConsentBanner";
import { FloatingContact } from "@/components/layout/FloatingContact";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { PhotoViewerProvider } from "@/components/photo/PhotoViewer";
import { RequestProvider } from "@/components/request/RequestDialog";
import { SiteEditProvider } from "@/components/site-edit/SiteEdit";
import { getLocale } from "@/i18n/server";
import { getNavigation, getRequestForm, getServices, getSettings, getSiteLook } from "@/lib/public-api";

// The phone browser's bar matches the website's dark header (the admin keeps the root layout's colors).
export const viewport: Viewport = { themeColor: "#1f1e1b" };

export default async function SiteLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  // Cached reads (lib/public-api.ts): the menus are in the first HTML; null falls back to built-in links.
  const [menus, settings, services, requestForm, look] = await Promise.all([
    getNavigation(locale),
    getSettings(locale),
    getServices(locale),
    getRequestForm(locale),
    getSiteLook(locale),
  ]);
  const analytics = settings.gtmContainerId !== "";
  return (
    // The website's look (concrete and dark glass, globals.css › Website skin) applies to the
    // public pages only; the admin lives outside this layout and keeps its own.
    <div className="site-skin">
      {/* The look the admin gave single texts and containers; a signed-in admin edits them in place. */}
      <SiteEditProvider styles={look.styles}>
      {/* The request form (the design's "Request" dialog), opened by any link to /#request; its fields are the admin's. */}
      <RequestProvider
        services={services.map((s) => ({ slug: s.slug, title: s.title }))}
        form={requestForm}
      >
        {/* Every photo below opens over the whole screen when clicked. */}
        <PhotoViewerProvider>
        <SiteHeader menus={menus} />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <SiteFooter menus={menus} analytics={analytics} />
        </PhotoViewerProvider>
        {/* Public pages only: the admin lives outside this layout. Both render nothing without a container ID. */}
        <ConsentBanner enabled={analytics} />
        <TagManager containerId={settings.gtmContainerId} />
        <CloudflareAnalytics />
        {/* Vercel Web Analytics and Speed Insights: cookieless, so no consent needed. They only send
            data on Vercel (turn both on in the Vercel project); locally they stay silent. */}
        <Analytics />
        <SpeedInsights />
        <FloatingContact />
      </RequestProvider>
      </SiteEditProvider>
    </div>
  );
}
