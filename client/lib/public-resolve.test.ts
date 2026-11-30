// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createResolver } from "./public-resolve.ts";

/** A fake API that gives `answers` in turn (then repeats the last), and a clock the test moves. */
function setup(answers: object[]) {
  let clock = 0;
  let calls = 0;
  const fetchImpl = (async () => Response.json(answers[Math.min(calls++, answers.length - 1)])) as typeof fetch;
  const resolve = createResolver("http://api.test", fetchImpl, () => clock);
  return { resolve, tick: (ms: number) => (clock += ms), calls: () => calls };
}

describe("createResolver", () => {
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
});
