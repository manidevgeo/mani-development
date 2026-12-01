import { Writable } from "node:stream";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createLogger } from "../../src/lib/logger.js";
import { ALLOWED_ORIGIN, buildTestApp } from "../helpers/app.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const { app, close } = buildTestApp();
afterAll(close);

describe("GET /api/health/live", () => {
  it("answers 200 without checking dependencies", async () => {
    const res = await request(app).get("/api/health/live");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("public caching", () => {
  it("lets shared caches keep public reads for a minute", async () => {
    const res = await request(app).get("/api/public/settings?locale=ka");

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=0, s-maxage=60, stale-while-revalidate=300");
    // CORS headers depend on the Origin, so a shared cache must keep one copy per Origin.
    expect(res.headers.vary).toMatch(/\bOrigin\b/);
  });

  it("keeps the reads that must be fresh out of shared caches", async () => {
    // Admin-built pages show edits at once, and the address lookup decides 404s and redirects.
    const page = await request(app).get("/api/public/pages/about?locale=ka");
    const resolve = await request(app).get("/api/public/resolve?path=/no-such-page");

    expect(page.status).toBe(200);
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(resolve.status).toBe(200);
    expect(resolve.headers["cache-control"]).toBe("no-store");
  });

  it("never caches an error, even on a public route", async () => {
    const missing = await request(app).get("/api/public/projects/no-such-project");
    const invalid = await request(app).get("/api/public/settings?locale=fr");

    expect(missing.status).toBe(404);
    expect(missing.headers["cache-control"]).toBe("no-store");
    expect(invalid.status).toBe(400);
    expect(invalid.headers["cache-control"]).toBe("no-store");
  });

  it("keeps admin and sign-in answers out of every cache", async () => {
    const res = await request(app).get("/api/auth/session");

    expect(res.status).toBe(401);
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("request logging", () => {
  it("logs real requests but not the health probes the host sends every few seconds", async () => {
    const lines: string[] = [];
    const logger = createLogger("info", new Writable({ write: (chunk, _enc, done) => (lines.push(String(chunk)), done()) }));
    const logged = buildTestApp({ logger });
    try {
      await request(logged.app).get("/api/health/live");
      await request(logged.app).get("/api/health/ready");
      await request(logged.app).get("/api/public/settings?locale=ka");
      const urls = lines.map((l) => (JSON.parse(l) as { req?: { url?: string } }).req?.url).filter(Boolean);
      expect(urls).toEqual(["/api/public/settings?locale=ka"]);
    } finally {
      await logged.close();
    }
  });
});

describe("request IDs", () => {
  it("adds a fresh X-Request-Id to every response", async () => {
    const res = await request(app).get("/api/health/live");

    expect(res.headers["x-request-id"]).toMatch(UUID);
  });

  it("ignores a client-supplied X-Request-Id", async () => {
    const res = await request(app).get("/api/health/live").set("X-Request-Id", "attacker-chosen");

    expect(res.headers["x-request-id"]).toMatch(UUID);
  });
});

describe("error envelope", () => {
  it("answers unknown routes with 404 NOT_FOUND and the request ID", async () => {
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route not found.", requestId: res.headers["x-request-id"] },
    });
  });

  it("answers malformed JSON with 400 MALFORMED_JSON", async () => {
    const res = await request(app)
      .post("/api/does-not-exist")
      .set("Content-Type", "application/json")
      .send('{"name": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("MALFORMED_JSON");
  });

  it("answers a body over 100 kB with 413 PAYLOAD_TOO_LARGE", async () => {
    const res = await request(app)
      .post("/api/does-not-exist")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ text: "x".repeat(101 * 1024) }));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("gives admin saves room for long texts in three languages (up to 1 MB)", async () => {
    const res = await request(app)
      .post("/api/admin/does-not-exist")
      .set("Origin", ALLOWED_ORIGIN)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ text: "ა".repeat(100_000) })); // about 300 kB

    // Parsed, then refused by the sign-in guard, not by the size limit.
    expect(res.status).toBe(401);
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "answers an unknown field named %s with 400, like any other unknown field",
    async (key) => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("Origin", ALLOWED_ORIGIN)
        .set("Content-Type", "application/json")
        .send(`{"email":"a@b.ge","password":"x","${key}":1}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_FAILED");
      expect(res.body.error.details.fieldErrors[key]).toEqual([{ code: "unrecognized_key" }]);
    },
  );

  it("answers a broken %-escape in the address with 400, not 500", async () => {
    const res = await request(app).get("/api/public/pages/%E0%A4%A");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it.each(["/api/public/projects/%00?locale=en", "/api/public/resolve?path=/a%00b"])(
    "refuses a NUL character in the address (%s) with 400",
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
    },
  );

  it("refuses a NUL character in a JSON body with 400 (PostgreSQL can't store it)", async () => {
    const res = await request(app)
      .post("/api/public/inquiries")
      .set("Content-Type", "application/json")
      .send({ name: "Nino\u0000", email: "nino@example.test", subject: "Hello there", message: "A message long enough." });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it("answers a non-JSON body on an unsafe method with 415 UNSUPPORTED_MEDIA_TYPE", async () => {
    const res = await request(app).post("/api/does-not-exist").set("Content-Type", "text/plain").send("hello");

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("lets an unsafe method without a body through to routing", async () => {
    const res = await request(app).delete("/api/does-not-exist");

    expect(res.status).toBe(404);
  });
});

describe("security headers", () => {
  it("sets helmet's headers and hides the framework", async () => {
    const res = await request(app).get("/api/health/live");

    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["strict-transport-security"]).toContain("max-age=");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("CORS", () => {
  it("echoes an allowed origin", async () => {
    const res = await request(app).get("/api/health/live").set("Origin", ALLOWED_ORIGIN);

    expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED_ORIGIN);
  });

  it("gives no CORS header to other origins", async () => {
    const res = await request(app).get("/api/health/live").set("Origin", "https://evil.example");

    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers a preflight from an allowed origin", async () => {
    const res = await request(app)
      .options("/api/health/live")
      .set("Origin", ALLOWED_ORIGIN)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Content-Type");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED_ORIGIN);
  });
});
