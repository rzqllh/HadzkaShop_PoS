import assert from "node:assert/strict";
import test from "node:test";
import { changeFilter, datePreset, filterDate } from "./filters";

test("Pagination preserves filters and does not reset the requested page", () => {
  const params = new URLSearchParams("status=COMPLETED&page=2&startDate=2026-04-01");
  const next = changeFilter(params, "page", "3");
  assert.equal(next.get("page"), "3");
  assert.equal(next.get("status"), "COMPLETED");
  assert.equal(next.get("startDate"), "2026-04-01");
  assert.equal(params.get("page"), "2");
});

test("Changing or clearing a filter restarts at page one", () => {
  const params = new URLSearchParams("status=PENDING&page=5");
  assert.equal(changeFilter(params, "endDate", "2026-05-17").get("page"), "1");
  assert.equal(changeFilter(params, "status", "ALL").has("status"), false);
  assert.equal(changeFilter(params, "status", null).get("page"), "1");
});

test("Period presets include both endpoints across month boundaries", () => {
  const today = new Date(2024, 2, 1);
  assert.deepEqual(datePreset(1, today), { startDate: "2024-03-01", endDate: "2024-03-01" });
  assert.equal(datePreset(7, today).startDate, "2024-02-24");
  assert.equal(datePreset(30, today).startDate, "2024-02-01");
});

test("Date filters preserve the calendar day and ignore invalid input", () => {
  assert.equal(filterDate("2024-02-29")?.getDate(), 29);
  assert.equal(filterDate("2026-02-29"), undefined);
  assert.equal(filterDate("invalid"), undefined);
  assert.equal(filterDate(null), undefined);
});
