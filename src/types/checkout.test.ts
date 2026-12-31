import assert from "node:assert/strict";
import test from "node:test";
import { checkoutInputSchema } from "./checkout";

const checkout = {
  clientRequestId: "1a06413d-ef15-488e-95e6-9dca4d97b0e7",
  items: [{ productId: "08b58f0d-f0fd-44a2-b9ec-b76876de07bb", quantity: 1 }],
  discount: null,
  taxRateOverride: null,
  shippingCost: "0",
  paymentMethod: "CASH",
  amountPaid: "20000",
};

test("checkout accepts Unicode notes within the limit and rejects oversize notes", () => {
  const note = "  Titip barang 🎁 — العربية  ";
  assert.equal(checkoutInputSchema.parse({ ...checkout, note }).note, note.trim());
  assert.equal(checkoutInputSchema.safeParse({ ...checkout, note: "x".repeat(1000) }).success, true);
  const tooLong = checkoutInputSchema.safeParse({ ...checkout, note: "x".repeat(5000) });
  assert.equal(tooLong.success, false);
  if (!tooLong.success) assert.ok(tooLong.error.issues.some(issue => issue.path.join(".") === "note"));
});
