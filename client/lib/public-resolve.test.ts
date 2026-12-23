// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PAUSE_AFTER_FAILURE_MS, createResolver, isDynamicPath } from "./public-resolve.ts";

/** A fake API that gives `answers` in turn (then repeats the last), and a clock the test moves. */
function setup(answers: object[]) {
  let clock = 0;
  let calls = 0;
  const fetchImpl = (async () => Response.json(answers[Math.min(calls++, answers.length - 1)])) as typeof fetch;
  const resolve = createResolver("http://api.test", fetchImpl, () => clock);
  return { resolve, tick: (ms: number) => (clock += ms), calls: () => calls };
}

describe("isDynamicPath", () => {
  it("looks up custom pages, projects and services, and never the fixed pages", () => {
    for (const path of ["/warranty", "/projects/vake", "/services/permits", "/services/permits/"]) assert.equal(isDynamicPath(path), true, path);
    for (const path of ["/", "/services", "/services/", "/projects", "/about", "/services/a/b"]) assert.equal(isDynamicPath(path), false, path);
  });
});

describe("createResolver", () => {
  it("knows a service's page", async () => {
    assert.deepEqual(await setup([{ kind: "service" }]).resolve("/services/permits"), { kind: "service" });
  });

  it("reuses an answer for a burst of requests to the same address", async () => {
    const t = setup([{ kind: "page" }]);
    await t.resolve("/warranty");
    t.tick(1_000);
    await t.resolve("/warranty");
    assert.equal(t.calls(), 1);
  });

  it("sees a page published a few seconds after its address was a 404", async () => {
    const t = setup([{ kind: "none" }, { kind: "page" }]);
    assert.deepEqual(await t.resolve("/warranty"), { kind: "none" });
    t.tick(3_000);
    assert.deepEqual(await t.resolve("/warranty"), { kind: "page" });
  });

  it("sees a redirect added a few seconds after the address was a page", async () => {
    const t = setup([{ kind: "page" }, { kind: "redirect", to: "/new" }]);
    await t.resolve("/old");
    t.tick(3_000);
    assert.deepEqual(await t.resolve("/old"), { kind: "redirect", to: "/new" });
  });

  it("after a failure, answers null at once for a few seconds, then asks the API again", async () => {
    let clock = 0;
    let calls = 0;
    let down = true;
    const fetchImpl = (async () => {
      calls++;
      if (down) throw new TypeError("fetch failed");
      return Response.json({ kind: "page" });
    }) as typeof fetch;
    const resolve = createResolver("http://api.test", fetchImpl, () => clock);

    assert.equal(await resolve("/a"), null);
    clock += 1_000;
    assert.equal(await resolve("/b"), null);
    assert.equal(calls, 1, "no second wait while the API is known to be down");

    down = false;
    clock += PAUSE_AFTER_FAILURE_MS;
    assert.deepEqual(await resolve("/a"), { kind: "page" });
    assert.equal(calls, 2);
  });
});
