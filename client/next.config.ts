import type { NextConfig } from "next";

// Without these a production build would quietly fall back to localhost: an empty site, a contact
// form that posts nowhere and localhost in every canonical, hreflang and sitemap URL. Fail the build
// instead, on either host: Vercel (VERCEL_ENV) or Netlify (CONTEXT, set during its builds).
const productionHost =
  process.env.VERCEL_ENV === "production" ? "Vercel → Settings → Environment Variables"
  : process.env.CONTEXT === "production" ? "Netlify → Site configuration → Environment variables"
  : null;
if (productionHost) {
  for (const name of ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_SITE_URL"]) {
    if (!process.env[name]?.startsWith("https://")) {
      throw new Error(`${name} must be set to an https:// address for a production build (${productionHost}).`);
    }
  }
}

const nextConfig: NextConfig = {
  // A separate folder lets a production build run while `next dev` uses .next (see the
  // "building" guide in node_modules/next/dist/docs). Unset = the usual .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    agentFeedback: true,
    // Tree-shake icon and chart barrels so routes only ship what they import.
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    qualities: [70, 80],
    formats: ["image/avif", "image/webp"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
