import type { Metadata, Viewport } from "next";
import { Arimo, Noto_Sans_Georgian } from "next/font/google";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { lang as rootLang } from "next/root-params";
import { SiteSettingsProvider } from "@/components/layout/SiteSettings";
import { InlineScript } from "@/components/ui/InlineScript";
import { ThemeSync } from "@/components/ui/ThemeSync";
import { ToastProvider } from "@/components/ui/Toast";
import { I18nProvider } from "@/i18n/client";
import { LOCALES, dirOf, htmlLangOf, ogLocaleOf } from "@/i18n/config";
import { getT, getUIResources } from "@/i18n/server";
import { getAddedLanguages, getSettings } from "@/lib/public-api";
import { SITE_NOINDEX, SITE_URL } from "@/lib/seo/metadata";
import "../globals.css";

// Brand book p.17: AR Archy is the Georgian heading face. Limited to the Georgian block, so Latin
// letters and digits in a heading fall through to Arial. Self-hosted from the client's font files.
const archy = localFont({
  variable: "--font-archy",
  src: [
    { path: "../fonts/ar-archy-200.woff2", weight: "200", style: "normal" },
    { path: "../fonts/ar-archy-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ar-archy-600.woff2", weight: "600", style: "normal" },
  ],
  declarations: [{ prop: "unicode-range", value: "U+10A0-10FF, U+1C90-1CBF, U+2D00-2D2F" }],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

// Arial is the brand's Latin and Cyrillic face and is used from the system. Arimo has the same
// metrics and only downloads where Arial is missing (Android, Linux), so it is never preloaded.
// Hebrew too (for an added Hebrew site language): each subset is its own file, by unicode-range, so
// Hebrew letters are downloaded only by pages that show some.
const arimo = Arimo({ variable: "--font-arimo", subsets: ["latin", "cyrillic", "hebrew"], display: "swap", preload: false });

// Arial has no Georgian letters: Georgian running text uses Noto Sans Georgian. It covers only the
// Georgian block (unicode-range), so it downloads only when Georgian text is on the page.
const kaSans = Noto_Sans_Georgian({
  variable: "--font-ka-sans",
  subsets: ["georgian"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

// The built-in languages are prerendered; languages the admin adds render on their first visit.
export async function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

// Defaults for every page (admin included); public routes add their own through lib/seo.
export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  const settings = await getSettings(locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("site.title"), template: `%s — ${settings.companyName}` },
    description: settings.defaultSeoDescription || t("site.description"),
    applicationName: settings.companyName,
    openGraph: { locale: ogLocaleOf(locale), siteName: settings.companyName },
    ...(SITE_NOINDEX ? { robots: { index: false, follow: false } } : {}),
    ...(settings.googleSiteVerification ? { verification: { google: settings.googleSiteVerification } } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f1ec" },
    { media: "(prefers-color-scheme: dark)", color: "#010101" },
  ],
};

// Runs before first paint so a saved dark/light preference never flashes.
const themeScript = `(function(){document.documentElement.classList.add("js");try{var t=localStorage.getItem("lintel:theme")||"light";if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  // Root param getter rather than `params`: it is known in every prerendered shell, including
  // fallback shells for paths that are not prerendered (unknown project slugs, the 404 catch-all).
  const lang = await rootLang();
  const ui = await getUIResources(lang);
  if (!ui) notFound();
  const [settings, added] = await Promise.all([getSettings(lang), getAddedLanguages()]);

  return (
    <html
      lang={htmlLangOf(lang)}
      dir={dirOf(lang)}
      data-theme="light"
      suppressHydrationWarning
      className={`${archy.variable} ${arimo.variable} ${kaSans.variable} antialiased`}
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body className="min-h-dvh">
        <I18nProvider locale={lang} resources={ui.resources} added={added}>
          <SiteSettingsProvider settings={settings}>
            <ThemeSync />
            <ToastProvider>{children}</ToastProvider>
          </SiteSettingsProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
