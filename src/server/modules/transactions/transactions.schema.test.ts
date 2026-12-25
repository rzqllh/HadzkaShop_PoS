import test from "node:test";
import assert from "node:assert/strict";
import { parseListFilters, parseExportFilters, transactionBusinessDateRange } from "./transactions.schema";
test("transaction filters reject negative and oversized pages without unscoped queries", () => {
  for (const page of ["-1", "0", "bad", "9999999999999999"]) assert.equal(parseListFilters({ page }).page, 1);
  assert.equal(parseListFilters({ page: "2", status: "COMPLETED" }).page, 2);
  assert.equal(parseListFilters({ status: "FAILED" }).status, undefined);
  assert.equal(parseExportFilters({ status: "FAILED" }).status, "FAILED");
  assert.throws(() => parseExportFilters({ status: "INVALID" }));
});

test("date filters use exact calendar dates and reject rollover",()=>{
  assert.equal(transactionBusinessDateRange("2026-02-30",undefined),undefined);
  assert.deepEqual(transactionBusinessDateRange("2026-12-25","2026-12-25"),{gte:new Date("2026-12-25T00:00:00Z"),lte:new Date("2026-12-25T00:00:00Z")});
});
