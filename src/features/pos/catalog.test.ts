import assert from "node:assert/strict";
import test from "node:test";
import { matchesProduct, isLowStock } from "./catalog";

const product = {
  name: "Buku tulis", sku: "BK-05", stock: 3, lowStockThreshold: 3, category: { id: "paper" },
};

test("The stock filter and product card share the same inclusive threshold", () => {
  assert.equal(isLowStock(product, 1), true);
  assert.equal(isLowStock({ ...product, lowStockThreshold: 0 }, 5), false);
  assert.equal(isLowStock({ ...product, lowStockThreshold: null }, 3), true);
  assert.equal(isLowStock({ ...product, stock: 0 }, 0), true);
});

test("Search by SKU or name respects the current category and stock filter", () => {
  const filters = { query: " bk-05 ", category: "paper", lowOnly: true, threshold: 1 };
  assert.ok(matchesProduct(product, filters));
  assert.ok(matchesProduct(product, { ...filters, query: " TULIS" }));
  assert.equal(matchesProduct(product, { ...filters, category: "other" }), false);
  assert.equal(matchesProduct({ ...product, stock: 8 }, filters), false);
  assert.ok(matchesProduct({ ...product, category: null }, { ...filters, category: "all" }));
});
