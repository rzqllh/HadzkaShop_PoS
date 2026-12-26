import assert from "node:assert/strict";
import test from "node:test";
import { revenueSeries } from "./revenue";

test("Revenue bars use a zero baseline and highlight the most recent peak once", () => {
  const { peak, total, heights } = revenueSeries([0, 50, 25, 50, 0, 1, 20]);
  assert.equal(peak, 3);
  assert.equal(total, 146);
  assert.deepEqual(heights, [0, 100, 50, 100, 0, 2, 40]);
});

test("A zero week has no peak, false slivers or divide by zero", () => {
  const week = revenueSeries(Array(7).fill(0));
  assert.equal(week.peak, null);
  assert.equal(week.total, 0);
  assert.deepEqual(week.heights, Array(7).fill(0));
});

test("Missing, malformed or incomplete weeks never become a zero total or a record", () => {
  for (const values of [
    [], [100], [100, null, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, NaN], [1, 0, 0, 0, 0, 0, Infinity],
  ]) {
    const week = revenueSeries(values);
    assert.equal(week.total, null);
    assert.equal(week.peak, null);
  }
});
