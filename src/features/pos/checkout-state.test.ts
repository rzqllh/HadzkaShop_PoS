import assert from "node:assert/strict";
import test from "node:test";
import { checkoutOutcome, posPreview } from "./checkout-state";

test("payment completion requires confirmed COMPLETED status, never generic success",()=>{
  assert.equal(checkoutOutcome({ success:true, message:"", status:"PENDING", transactionId:"qris" }),"pending");
  assert.equal(checkoutOutcome({ success:true, message:"", status:"CREATING_PAYMENT", transactionId:"qris" }),"pending");
  assert.equal(checkoutOutcome({ success:true, message:"" }),"uncertain");
  assert.equal(checkoutOutcome({ success:false, message:"", retryRequired:true }),"uncertain");
  assert.equal(checkoutOutcome({ success:true, message:"", status:"COMPLETED" }),"complete");
  assert.equal(checkoutOutcome({ success:false, message:"", status:"FAILED" }),"failed");
});
test("POS preview rounds unit prices, discount and shipping the same way as checkout",()=>{
  const totals=posPreview({lines:[{price:100.5,qty:2}],discount:10.5,taxRate:10,shipping:2.4,cash:250});
  assert.deepEqual(totals,{subtotal:202,discount:11,taxRate:10,taxAmount:19,shipping:2,total:212,changeDue:38});
});

test("missing payment confirmation cannot report a successful sale", () => {
  for (const status of ["CREATING_PAYMENT", "PENDING", undefined]) {
    assert.equal(checkoutOutcome({ success: true, message: "", status }), "uncertain");
  }
  assert.equal(checkoutOutcome({ success: false, message: "", retryRequired: true, status: "FAILED" }), "uncertain");
});

test("a confirmed terminal unsuccessful payment can release the retry lock", () => {
  for (const status of ["FAILED", "EXPIRED", "CANCELLED", "REFUNDED"]) {
    assert.equal(checkoutOutcome({ success: false, message: "", status, transactionId: "fixture" }), "failed");
  }
});
