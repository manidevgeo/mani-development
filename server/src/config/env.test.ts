import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, loadScriptConfig } from "./env.js";

const valid = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5434/mani_dev",
  CORS_ORIGINS: "http://localhost:3000, https://www.manidevelopment.ge",
  PUBLIC_SITE_URL: "http://localhost:3000",
};

const cloudflare = {
  MEDIA_PROVIDER: "cloudflare",
  CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  CLOUDFLARE_IMAGES_API_TOKEN: "test-token-0123456789abcdef",
  CLOUDFLARE_IMAGES_ACCOUNT_HASH: "AbCdEf123456",
};

/** Production also needs the website's refresh secret, https addresses and a stated mail transport. */
const site = {
  REVALIDATE_SECRET: "r".repeat(32),
  CORS_ORIGINS: "https://www.manidevelopment.ge",
  PUBLIC_SITE_URL: "https://www.manidevelopment.ge",
  MAIL_TRANSPORT: "none",
};

function problemsOf(source: Record<string, string | undefined>): string[] {
  try {
    loadConfig(source);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  throw new Error("expected loadConfig to throw a ConfigError");
}

describe("loadConfig", () => {
  it("parses a valid environment and applies defaults", () => {
    const config = loadConfig(valid);

    expect(config).toEqual({
      nodeEnv: "development",
      port: 4000,
      databaseUrl: valid.DATABASE_URL,
      corsOrigins: ["http://localhost:3000", "https://www.manidevelopment.ge"],
      logLevel: "info",
      trustProxyHops: 0,
      publicSiteUrl: "http://localhost:3000",
      sessionIdleMinutes: 720,
      sessionMaxDays: 7,
      mailTransport: "none",
      // Development runs on plain http://localhost, so the cookie can't be Secure or __Host-.
      sessionCookie: { name: "sid", secure: false },
      apiPublicUrl: "http://localhost:4000",
      turnstileSecret: null,
      siteRevalidate: null,
      adminRateLimit: null,
      smtp: null,
      media: { provider: "local", dir: "uploads" },
    });
  });

  it("uses a Secure __Host- cookie everywhere except development", () => {
    for (const NODE_ENV of ["test", "production"]) {
      const config = loadConfig({ ...valid, ...cloudflare, ...site, NODE_ENV, TRUST_PROXY_HOPS: "1" });

      expect(config.sessionCookie).toEqual({ name: "__Host-sid", secure: true });
    }
  });

  it("requires PUBLIC_SITE_URL to be an exact origin", () => {
    expect(problemsOf({ ...valid, PUBLIC_SITE_URL: undefined })[0]).toMatch(/PUBLIC_SITE_URL/);
    expect(problemsOf({ ...valid, PUBLIC_SITE_URL: "https://www.manidevelopment.ge/admin" })[0]).toMatch(
      /PUBLIC_SITE_URL/,
    );
  });

  it("refuses the console mail transport outside development (it would print reset links to logs)", () => {
    expect(loadConfig({ ...valid, MAIL_TRANSPORT: "console" }).mailTransport).toBe("console");
    expect(problemsOf({ ...valid, NODE_ENV: "test", MAIL_TRANSPORT: "console" })[0]).toMatch(/MAIL_TRANSPORT/);
  });

  it("reads the Gmail SMTP settings, with Gmail's server and port 465 by default", () => {
    const config = loadConfig({ ...valid, MAIL_TRANSPORT: "smtp", SMTP_USER: "info@manidevelopment.ge", SMTP_APP_PASSWORD: "abcd efgh ijkl mnop" });

    expect(config.mailTransport).toBe("smtp");
    expect(config.smtp).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      user: "info@manidevelopment.ge",
      password: "abcd efgh ijkl mnop",
      from: "MANI DEVELOPMENT <info@manidevelopment.ge>",
    });
    expect(loadConfig(valid).smtp).toBeNull();
  });

  it("names the missing SMTP settings and never repeats the password in a problem", () => {
    expect(problemsOf({ ...valid, MAIL_TRANSPORT: "smtp" })).toEqual([
      "SMTP_USER is required when MAIL_TRANSPORT=smtp",
      "SMTP_APP_PASSWORD is required when MAIL_TRANSPORT=smtp",
    ]);
    const problems = problemsOf({ ...valid, MAIL_TRANSPORT: "smtp", SMTP_USER: "not-an-email", SMTP_APP_PASSWORD: "secret-pass-1234" });
    expect(problems.join("\n")).toMatch(/SMTP_USER/);
    expect(problems.join("\n")).not.toContain("secret-pass-1234");
  });

  it("accepts session lengths within limits", () => {
    const config = loadConfig({ ...valid, SESSION_IDLE_MINUTES: "60", SESSION_MAX_DAYS: "3" });

    expect(config.sessionIdleMinutes).toBe(60);
    expect(config.sessionMaxDays).toBe(3);
    expect(problemsOf({ ...valid, SESSION_MAX_DAYS: "90" })[0]).toMatch(/SESSION_MAX_DAYS/);
  });

  it("names every missing required variable at once", () => {
    const problems = problemsOf({});

    expect(problems.join("\n")).toMatch(/NODE_ENV/);
    expect(problems.join("\n")).toMatch(/DATABASE_URL/);
    expect(problems.join("\n")).toMatch(/CORS_ORIGINS/);
  });

  it("rejects a database URL that is not PostgreSQL", () => {
    const problems = problemsOf({ ...valid, DATABASE_URL: "mysql://localhost/db" });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/DATABASE_URL/);
  });

  it.each(["*", "https://www.manidevelopment.ge/path", "not-a-url", "ftp://example.com"])(
    "rejects the CORS origin %s",
    (origin) => {
      const problems = problemsOf({ ...valid, CORS_ORIGINS: origin });

      expect(problems[0]).toMatch(/CORS_ORIGINS/);
    },
  );

  it.each(["0", "70000", "abc", "40.5"])("rejects PORT=%s", (port) => {
    const problems = problemsOf({ ...valid, PORT: port });

    expect(problems[0]).toMatch(/PORT/);
  });

  it("requires TRUST_PROXY_HOPS in production", () => {
    const problems = problemsOf({ ...valid, NODE_ENV: "production" });

    expect(problems[0]).toMatch(/TRUST_PROXY_HOPS/);
  });

  it("lists the production-only requirement together with other problems", () => {
    const problems = problemsOf({ NODE_ENV: "production" });

    expect(problems.join("\n")).toMatch(/DATABASE_URL/);
    expect(problems.join("\n")).toMatch(/CORS_ORIGINS/);
    expect(problems.join("\n")).toMatch(/TRUST_PROXY_HOPS/);
  });

  it("accepts a production environment with TRUST_PROXY_HOPS set", () => {
    const config = loadConfig({ ...valid, ...cloudflare, ...site, NODE_ENV: "production", TRUST_PROXY_HOPS: "2", PORT: "10000" });

    expect(config.trustProxyHops).toBe(2);
    expect(config.port).toBe(10000);
  });

  it("refuses TRUST_PROXY_HOPS=0 in production, where a proxy is always in front", () => {
    const problems = problemsOf({ ...valid, ...cloudflare, ...site, NODE_ENV: "production", TRUST_PROXY_HOPS: "0" });

    expect(problems).toEqual(["TRUST_PROXY_HOPS must be at least 1 in production (the app always runs behind a proxy)"]);
  });

  it.each([
    { PUBLIC_SITE_URL: "http://www.manidevelopment.ge" },
    { CORS_ORIGINS: "https://www.manidevelopment.ge, http://staging.manidevelopment.ge" },
  ])("refuses a plain http:// address in production (%o)", (override) => {
    const problems = problemsOf({ ...valid, ...cloudflare, ...site, ...override, NODE_ENV: "production", TRUST_PROXY_HOPS: "1" });

    expect(problems).toEqual(["PUBLIC_SITE_URL and CORS_ORIGINS must use https:// in production"]);
  });

  it("requires MAIL_TRANSPORT to be stated in production, so email can't be off by accident", () => {
    const problems = problemsOf({ ...valid, ...cloudflare, ...site, MAIL_TRANSPORT: undefined, NODE_ENV: "production", TRUST_PROXY_HOPS: "1" });

    expect(problems).toEqual(["MAIL_TRANSPORT is required in production (smtp, or none to send no email)"]);
  });
});

describe("website refresh", () => {
  it("builds the site refresh target from PUBLIC_SITE_URL and REVALIDATE_SECRET", () => {
    const config = loadConfig({ ...valid, REVALIDATE_SECRET: "x".repeat(32) });
    expect(config.siteRevalidate).toEqual({ url: "http://localhost:3000/api/revalidate", secret: "x".repeat(32) });
  });

  it("leaves the site refresh off when REVALIDATE_SECRET is unset outside production", () => {
    expect(loadConfig(valid).siteRevalidate).toBeNull();
  });

  it("rejects a short REVALIDATE_SECRET", () => {
    expect(problemsOf({ ...valid, REVALIDATE_SECRET: "short" }).join(" | ")).toMatch(/REVALIDATE_SECRET/);
  });

  it("requires REVALIDATE_SECRET in production", () => {
    const prod = { ...valid, ...cloudflare, NODE_ENV: "production", TRUST_PROXY_HOPS: "1" };
    expect(problemsOf(prod)).toContain("REVALIDATE_SECRET is required in production (the website's instant refresh)");
  });
});

describe("media storage", () => {
  it("uses Cloudflare Images when its three settings are given", () => {
    expect(loadConfig({ ...valid, ...cloudflare }).media).toEqual({
      provider: "cloudflare",
      accountId: cloudflare.CLOUDFLARE_ACCOUNT_ID,
      apiToken: cloudflare.CLOUDFLARE_IMAGES_API_TOKEN,
      accountHash: cloudflare.CLOUDFLARE_IMAGES_ACCOUNT_HASH,
    });
  });

  it("names each missing Cloudflare setting", () => {
    const problems = problemsOf({ ...valid, MEDIA_PROVIDER: "cloudflare" });
    const all = problems.join(" | ");
    expect(all).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
    expect(all).toMatch(/CLOUDFLARE_IMAGES_API_TOKEN/);
    expect(all).toMatch(/CLOUDFLARE_IMAGES_ACCOUNT_HASH/);
  });

  it("refuses local photo storage in production", () => {
    expect(problemsOf({ ...valid, ...site, NODE_ENV: "production", TRUST_PROXY_HOPS: "1" })[0]).toMatch(/MEDIA_PROVIDER/);
  });
});

describe("admin rate limit", () => {
  it("keeps the built-in limit when ADMIN_RATE_LIMIT is unset", () => {
    expect(loadConfig(valid).adminRateLimit).toBeNull();
  });

  it("lets a test stack raise the admin limit (the browser tests run hundreds of admin calls)", () => {
    expect(loadConfig({ ...valid, ADMIN_RATE_LIMIT: "100000" }).adminRateLimit).toBe(100000);
  });

  it("rejects a limit that is not a positive whole number", () => {
    expect(problemsOf({ ...valid, ADMIN_RATE_LIMIT: "0" }).join("\n")).toMatch(/ADMIN_RATE_LIMIT/);
    expect(problemsOf({ ...valid, ADMIN_RATE_LIMIT: "lots" }).join("\n")).toMatch(/ADMIN_RATE_LIMIT/);
  });

  it("refuses ADMIN_RATE_LIMIT in production, where the built-in limit protects the admin", () => {
    const prod = { ...valid, ...cloudflare, ...site, NODE_ENV: "production", TRUST_PROXY_HOPS: "1", ADMIN_RATE_LIMIT: "100000" };

    expect(problemsOf(prod)).toContain("ADMIN_RATE_LIMIT is not allowed in production (it is for test stacks only)");
  });
});

describe("loadScriptConfig (command-line scripts need only the database)", () => {
  it("reads DATABASE_URL alone", () => {
    expect(loadScriptConfig({ DATABASE_URL: valid.DATABASE_URL })).toEqual({ databaseUrl: valid.DATABASE_URL });
  });

  it("names DATABASE_URL when it is missing or wrong", () => {
    for (const DATABASE_URL of [undefined, "mysql://localhost/db"]) {
      expect(() => loadScriptConfig({ DATABASE_URL })).toThrow(/DATABASE_URL/);
    }
  });
});
