// Whether this deployment may appear in search results. Shared by proxy.ts (X-Robots-Tag header),
// the page metadata (robots meta tag) and app/robots.ts (sitemap line). No imports: the proxy uses it.

type DeploymentEnv = { SITE_NOINDEX?: string; VERCEL_ENV?: string; CONTEXT?: string };

/**
 * True for staging and previews: SITE_NOINDEX=1 set by hand, a Vercel preview or `vercel dev`
 * deployment (VERCEL_ENV), or a Netlify deploy preview or branch deploy (CONTEXT, set during Netlify
 * builds). Production (VERCEL_ENV / CONTEXT = "production", or neither set) stays indexable.
 */
export function isNoindexDeployment(env: DeploymentEnv): boolean {
  if (env.SITE_NOINDEX === "1") return true;
  if (env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development") return true;
  return env.CONTEXT === "deploy-preview" || env.CONTEXT === "branch-deploy";
}

/** This deployment's answer. Each variable is read by name, so every runtime sees it. */
export const SITE_NOINDEX = isNoindexDeployment({
  SITE_NOINDEX: process.env.SITE_NOINDEX,
  VERCEL_ENV: process.env.VERCEL_ENV,
  CONTEXT: process.env.CONTEXT,
});
