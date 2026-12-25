import test from "node:test";
import assert from "node:assert/strict";
import { parseListFilters, parseExportFilters } from "./transactions.schema";
test("transaction filters reject negative and oversized pages without unscoped queries", () => {
  for (const page of ["-1", "0", "bad", "9999999999999999"]) assert.equal(parseListFilters({ page }).page, 1);
  assert.equal(parseListFilters({ page: "2", status: "COMPLETED" }).page, 2);
  assert.equal(parseListFilters({ status: "FAILED" }).status, undefined);
  assert.equal(parseExportFilters({ status: "FAILED" }).status, "FAILED");
  assert.throws(() => parseExportFilters({ status: "INVALID" }));
});
