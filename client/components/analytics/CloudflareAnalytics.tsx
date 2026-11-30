import Script from "next/script";

const TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN ?? "";

/**
 * Cloudflare Web Analytics. It sets no cookies and stores nothing on the visitor's device, so it
 * runs without the consent banner (unlike Tag Manager). Public pages only: the admin is outside the
 * (site) layout. Renders nothing when no token is set, so local development sends no visits.
 * The beacon follows client-side page changes on its own.
 */
export function CloudflareAnalytics() {
  if (!/^[a-f0-9]{32}$/.test(TOKEN)) return null;
  return (
    <Script
      id="cf-web-analytics"
      strategy="afterInteractive"
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token: TOKEN })}
    />
  );
}
