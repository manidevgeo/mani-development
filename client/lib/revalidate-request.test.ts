// Run with `npm test` (Node's own test runner; Node 24 reads TypeScript directly).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkRevalidateRequest } from "./revalidate-request.ts";

const SECRET = "s".repeat(32);

describe("checkRevalidateRequest", () => {
  it("is unavailable until the website has a secret", () => {
    assert.deepEqual(checkRevalidateRequest(SECRET, undefined, { tags: ["settings"] }), { status: 503 });
    assert.deepEqual(checkRevalidateRequest("short", "short", { tags: ["settings"] }), { status: 503 });
  });

  it("refuses a missing or wrong secret", () => {
    assert.deepEqual(checkRevalidateRequest(null, SECRET, { tags: ["settings"] }), { status: 401 });
    assert.deepEqual(checkRevalidateRequest("t".repeat(32), SECRET, { tags: ["settings"] }), { status: 401 });
  });

  it("refuses bodies that aren't a short list of known tags", () => {
    for (const body of [{ tags: ["../etc"] }, { tags: [] }, { tags: "settings" }, null, { tags: Array(21).fill("pages") }]) {
      assert.deepEqual(checkRevalidateRequest(SECRET, SECRET, body), { status: 400 }, JSON.stringify(body));
    }
  });

  it("accepts known tags and drops repeats", () => {
    assert.deepEqual(checkRevalidateRequest(SECRET, SECRET, { tags: ["pages", "page:about-us", "pages"] }), {
      status: 200,
      tags: ["pages", "page:about-us"],
    });
  });
});
