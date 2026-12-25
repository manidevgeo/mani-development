import cors, { type CorsOptions } from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import type { Config } from "./config/env.js";
import { createMailer, type Mailer } from "./integrations/mailer.js";
import { createMediaStorage, type MediaStorage } from "./integrations/media-storage.js";
import { createSiteRevalidator, type SiteRevalidator } from "./integrations/site-revalidator.js";
import { createTurnstileCheck, type SpamCheck } from "./integrations/turnstile.js";
import { createBackgroundTasks, type BackgroundTasks } from "./lib/background.js";
import { systemClock, type Clock } from "./lib/clock.js";
import type { Database } from "./lib/db.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFound } from "./middleware/not-found.js";
import { originCheck } from "./middleware/origin-check.js";
import { rejectNul } from "./middleware/reject-nul.js";
import { setActivityErrorLogger } from "./lib/activity.js";
import { createRateLimiters, DEFAULT_RATE_LIMITS, type RateLimits } from "./middleware/rate-limits.js";
import { requestContext } from "./middleware/request-context.js";
import { requireAdmin } from "./middleware/require-admin.js";
import { requireJsonBody } from "./middleware/require-json-body.js";
import { revalidateAfterWrite } from "./middleware/revalidate-after-write.js";
import { limitToEditPage, requireArea, requireMediaAccess, requireOwner, requireTranslationAccess } from "./modules/access/permissions.js";
import { adminAccessRoutes } from "./modules/access/access.routes.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";
import { activityRoutes, dashboardRoutes, notificationRoutes, searchRoutes } from "./modules/admin/overview.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { adminRedirectRoutes, publicPathRoutes } from "./modules/content/redirects.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { adminInquiryRoutes, publicInquiryRoutes } from "./modules/inquiries/inquiries.routes.js";
import { adminContactFormRoutes, publicContactFormRoutes } from "./modules/inquiries/contact-form.routes.js";
import { adminRequestFormRoutes, publicRequestFormRoutes } from "./modules/inquiries/request-form.routes.js";
import { adminEmailRoutingRoutes } from "./modules/notifications/email-routing.routes.js";
import { contentTranslationRoutes } from "./modules/languages/content-translations.js";
import { addedLanguages, adminLanguageRoutes, publicLanguageRoutes } from "./modules/languages/languages.js";
import { mediaRoutes } from "./modules/media/media.routes.js";
import { publicNavigationRoutes } from "./modules/pages/menu.js";
import { adminPageRoutes, publicPageRoutes } from "./modules/pages/pages.routes.js";
import { adminProjectRoutes, publicProjectRoutes } from "./modules/projects/projects.routes.js";
import { adminNavigationRoutes } from "./modules/site/navigation.routes.js";
import { adminReviewRoutes, publicReviewRoutes } from "./modules/site/reviews.routes.js";
import { adminServiceRoutes, publicServiceRoutes } from "./modules/site/services.routes.js";
import { adminSiteLookRoutes, publicSiteLookRoutes } from "./modules/site/site-look.routes.js";
import { adminSettingsRoutes, publicSettingsRoutes } from "./modules/site/settings.routes.js";
import { adminSlideRoutes, publicSlideRoutes } from "./modules/site/slides.routes.js";
import { adminTeamRoutes, publicTeamRoutes } from "./modules/site/team.routes.js";
import { adminTestimonialRoutes, publicTestimonialRoutes } from "./modules/site/testimonials.routes.js";

export type AppDeps = {
  config: Config;
  logger: Logger;
  db: Database;
  /** Defaults to the transport named by MAIL_TRANSPORT. */
  mailer?: Mailer;
  clock?: Clock;
  /** Overrides for individual rate limits (tests use small or large values). */
  limits?: Partial<RateLimits>;
  /** Work that outlives its request (emails). Pass one in to be able to wait for it at shutdown. */
  tasks?: BackgroundTasks;
  /** Photo storage; defaults to the one named by MEDIA_PROVIDER. */
  storage?: MediaStorage;
  /** Contact-form spam check; defaults to Cloudflare Turnstile when TURNSTILE_SECRET_KEY is set, else none. */
  spamCheck?: SpamCheck | null;
  /** Tells the website which cached content an admin save changed; defaults to the one named by REVALIDATE_SECRET. */
  revalidator?: SiteRevalidator;
};

/** Routes that use the session cookie: credentialed CORS, origin check, no caching. */
const COOKIE_ROUTES = ["/api/auth", "/api/admin"];
const usesCookie = (path: string) => COOKIE_ROUTES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

const noStore = (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "no-store");
  next();
};

/**
 * Public reads may be kept by a shared cache for a minute and served stale for five while it
 * refreshes: the website's own data cache already treats a minute as fresh. Errors replace this
 * with no-store (middleware/error-handler.ts), so a 404 or a failed validation is never cached.
 * Two reads stay out of shared caches because their callers need the current answer: admin-built
 * pages (the website caches them itself and refreshes them the moment an admin saves, see
 * middleware/revalidate-after-write.ts) and the address lookup (it decides 404s and redirects).
 * CORS headers are only sent to allowed origins, so every answer varies by Origin.
 */
const PUBLIC_CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
const ALWAYS_FRESH = ["/pages/", "/resolve"];
const publicCache = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === "GET" || req.method === "HEAD") {
    res.vary("Origin");
    res.set("Cache-Control", ALWAYS_FRESH.some((prefix) => req.path.startsWith(prefix)) ? "no-store" : PUBLIC_CACHE);
  }
  next();
};

/**
 * Builds the Express app without starting a server, so tests can use it directly.
 * Pipeline: docs/BACKEND_MASTER_PLAN.md §3.2.
 */
export function createApp({ config, logger, db, mailer, clock = systemClock, limits = {}, tasks, storage, spamCheck, revalidator }: AppDeps) {
  const app = express();
  const prisma = db.prisma;
  const limiters = createRateLimiters({ ...DEFAULT_RATE_LIMITS, ...limits });
  const guard = requireAdmin({ config, prisma, clock });
  const auth = createAuthService({
    config,
    prisma,
    clock,
    mailer: mailer ?? createMailer(config, logger),
    logger,
    tasks: tasks ?? createBackgroundTasks(logger),
  });

  setActivityErrorLogger(logger);
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops);

  app.use(helmet());
  app.use(requestContext(logger));
  // Exact allow-list; credentials only where the session cookie is used (docs/SECURITY_PLAN.md §5).
  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      const options: CorsOptions = {
        origin: origin !== undefined && config.corsOrigins.includes(origin),
        credentials: usesCookie(req.url ?? ""),
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type"],
        maxAge: 600,
      };
      callback(null, options);
    }),
  );
  app.use(requireJsonBody);
  // Admin saves may carry long texts in three languages (Georgian is 3 bytes a character), so they
  // get more room than the public forms.
  const smallJson = express.json({ limit: "100kb", strict: true });
  const adminJson = express.json({ limit: "1mb", strict: true });
  app.use((req, res, next) => (req.path.startsWith("/api/admin/") ? adminJson : smallJson)(req, res, next));
  app.use(rejectNul);

  app.use("/api/health", healthRoutes(db));

  // Locally stored photos (development). Other sites (the website on another port) may show them.
  if (config.media.provider === "local") {
    app.use(
      "/media",
      (_req, res, next) => {
        res.set("Cross-Origin-Resource-Policy", "cross-origin");
        next();
      },
      // A missing file falls through to the JSON 404 below (not a 500).
      express.static(config.media.dir, { fallthrough: true, immutable: true, maxAge: "365d", index: false }),
    );
  }

  app.use("/api/public", publicCache);
  // Languages the admin added: answered in their base language, then translated.
  app.use("/api/public", addedLanguages({ prisma }));
  app.use("/api/public/languages", publicLanguageRoutes({ prisma }));
  app.use("/api/public/projects", publicProjectRoutes({ config, prisma }));
  app.use("/api/public/pages", publicPageRoutes({ config, prisma }));
  app.use("/api/public/navigation", publicNavigationRoutes({ prisma }));
  app.use("/api/public", publicPathRoutes({ prisma }));
  app.use("/api/public/services", publicServiceRoutes({ config, prisma }));
  app.use("/api/public/team", publicTeamRoutes({ config, prisma }));
  app.use("/api/public/testimonials", publicTestimonialRoutes({ prisma }));
  app.use("/api/public/slides", publicSlideRoutes({ config, prisma }));
  app.use("/api/public/settings", publicSettingsRoutes({ config, prisma }));
  app.use("/api/public/site-look", publicSiteLookRoutes({ config, prisma }));
  app.use("/api/public/contact-form", publicContactFormRoutes({ prisma }));
  app.use("/api/public/request-form", publicRequestFormRoutes({ prisma }));
  // One spam check shared by the contact form and the review form.
  const formSpamCheck =
    spamCheck !== undefined ? spamCheck : config.turnstileSecret ? createTurnstileCheck(config.turnstileSecret, logger) : null;
  app.use(
    "/api/public/inquiries",
    publicInquiryRoutes({ prisma, clock, spamCheck: formSpamCheck, limiters: [limiters.inquiry, limiters.inquiryDaily] }),
  );
  app.use(
    "/api/public/reviews",
    publicReviewRoutes({ prisma, clock, spamCheck: formSpamCheck, limiters: [limiters.review, limiters.reviewDaily] }),
  );

  app.use(COOKIE_ROUTES, noStore, originCheck(config.corsOrigins), limiters.admin);
  app.use("/api/auth", authRoutes({ config, prisma, auth, requireAdmin: guard, limiters, clock }));
  // Every admin route sits behind the guard, so a new one can't accidentally be public.
  app.use("/api/admin", guard);
  // People who only have the website's "Edit page" button reach nothing but what it needs.
  app.use("/api/admin", limitToEditPage());
  // After a successful save, the website refreshes what changed before the admin gets the answer.
  app.use("/api/admin", revalidateAfterWrite(revalidator ?? createSiteRevalidator(config.siteRevalidate, logger)));
  app.use("/api/admin", adminRoutes());
  // Each area checks the signed-in person's role: reads need "view", changes need "edit"
  // (modules/access/permissions.ts). People and roles are for Owners only.
  app.use("/api/admin/media", requireMediaAccess(), mediaRoutes({ config, prisma, storage: storage ?? createMediaStorage(config) }));
  app.use("/api/admin/projects", requireArea("projects", { alsoReadableWith: ["testimonials"] }), adminProjectRoutes({ config, prisma }));
  app.use("/api/admin/pages", requireArea("pages"), adminPageRoutes({ config, prisma, clock }));
  app.use("/api/admin/services", requireArea("services"), adminServiceRoutes({ config, prisma }));
  app.use("/api/admin/team", requireArea("team"), adminTeamRoutes({ config, prisma }));
  app.use("/api/admin/testimonials", requireArea("testimonials"), adminTestimonialRoutes({ prisma }));
  app.use("/api/admin/reviews", requireArea("reviews"), adminReviewRoutes({ prisma, clock }));
  app.use("/api/admin/slides", requireArea("slider"), adminSlideRoutes({ config, prisma }));
  app.use("/api/admin/navigation", requireArea("navigation"), adminNavigationRoutes({ prisma }));
  app.use("/api/admin/settings", requireArea("settings"), adminSettingsRoutes({ config, prisma }));
  // Fixed texts and single colors show on every page: changing them belongs to settings.
  app.use("/api/admin/site-look", requireArea("settings", { alsoReadableWith: ["pages"] }), adminSiteLookRoutes({ config, prisma }));
  app.use("/api/admin/inquiries", requireArea("inquiries"), adminInquiryRoutes({ prisma }));
  // The forms belong to the inquiries area: whoever handles the messages shapes the forms. The
  // contact form has no admin page any more (the Contact page asks for calls through the request
  // form); its API and saved messages stay.
  app.use("/api/admin/contact-form", requireArea("inquiries"), adminContactFormRoutes({ prisma }));
  app.use("/api/admin/request-form", requireArea("inquiries"), adminRequestFormRoutes({ prisma }));
  // Who is emailed about what belongs to settings; account alerts are routed by Owners only.
  app.use("/api/admin/email-notifications", requireArea("settings"), adminEmailRoutingRoutes({ prisma, clock }));
  // Added languages belong to the settings area: they change the whole website.
  app.use("/api/admin/languages", requireArea("settings"), adminLanguageRoutes({ prisma, getApp: () => app }));
  // The same translations, beside the other languages in every editor.
  app.use("/api/admin/translations", requireTranslationAccess(), contentTranslationRoutes({ prisma }));
  app.use("/api/admin/redirects", requireArea("redirects"), adminRedirectRoutes({ prisma }));
  app.use("/api/admin/access", requireOwner(), adminAccessRoutes({ config, prisma, clock, auth }));
  // Shown to everyone signed in, each limited to the areas the role may see.
  app.use("/api/admin/notifications", notificationRoutes({ prisma }));
  app.use("/api/admin/activity", activityRoutes({ prisma }));
  app.use("/api/admin/dashboard", dashboardRoutes({ prisma, clock }));
  app.use("/api/admin/search", searchRoutes({ prisma }));

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
