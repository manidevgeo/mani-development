// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { featureColumns } from "./builtin-layout.ts";

const tokens = (classes: string) => classes.split(/\s+/).filter(Boolean);
const gridTokens = (classes: string) => tokens(classes).filter((c) => /^lg:col-(start|span)-/.test(c));

describe("featureColumns", () => {
  it("keeps today's About layout: photo left in 5 columns, text from column 7", () => {
    const { photo, text } = featureColumns(true, "left");
    assert.deepEqual(gridTokens(photo).sort(), ["lg:col-span-5"]);
    assert.deepEqual(gridTokens(text).sort(), ["lg:col-span-6", "lg:col-start-7"]);
  });

  it("puts the photo on the right without overlapping the text", () => {
    const { photo, text } = featureColumns(true, "right");
    assert.deepEqual(gridTokens(photo).sort(), ["lg:col-span-5", "lg:col-start-8"]);
    assert.deepEqual(gridTokens(text).sort(), ["lg:col-span-6", "lg:col-start-1"]);
  });

  it("gives the text one start and one span when there is no photo", () => {
    for (const side of ["left", "right"] as const) {
      const { text } = featureColumns(false, side);
      assert.deepEqual(gridTokens(text).sort(), ["lg:col-span-8", "lg:col-start-1"], side);
    }
  });
});

import { factColumns } from "./builtin-layout.ts";

describe("factColumns", () => {
  it("keeps today's three facts in one row of three", () => {
    assert.equal(factColumns(3), "grid-cols-3");
  });

  it("keeps a fourth fact in the same row instead of wrapping it alone", () => {
    assert.equal(factColumns(4), "grid-cols-2 sm:grid-cols-4");
  });

  it("doesn't leave empty columns for one or two facts", () => {
    assert.equal(factColumns(2), "grid-cols-2");
    assert.equal(factColumns(1), "grid-cols-1");
  });
});
