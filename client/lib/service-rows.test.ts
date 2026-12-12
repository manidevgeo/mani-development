// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { balancedRows } from "./service-rows.ts";

describe("balancedRows", () => {
  it("keeps the design's rows for up to ten services", () => {
    assert.deepEqual(balancedRows(4), [4]);
    assert.deepEqual(balancedRows(5), [5]);
    assert.deepEqual(balancedRows(7), [3, 4]);
    assert.deepEqual(balancedRows(9), [4, 5]);
    assert.deepEqual(balancedRows(10), [5, 5]);
  });

  it("fills every row past ten, the shorter rows first", () => {
    assert.deepEqual(balancedRows(11), [3, 4, 4]);
    assert.deepEqual(balancedRows(13), [4, 4, 5]);
    assert.deepEqual(balancedRows(16), [4, 4, 4, 4]);
  });

  it("places every service, never more than five to a row", () => {
    for (let n = 0; n <= 40; n++) {
      const rows = balancedRows(n);
      assert.equal(rows.reduce((a, b) => a + b, 0), n);
      assert.ok(rows.every((r) => r >= 1 && r <= 5));
      if (rows.length) assert.ok(Math.max(...rows) - Math.min(...rows) <= 1);
    }
  });
});
