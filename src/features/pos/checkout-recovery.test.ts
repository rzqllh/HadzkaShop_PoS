import assert from "node:assert/strict";
import test from "node:test";
import { readRecovery, writeRecovery, clearRecovery, recoveryOutcome, isTerminalRecoveryFailure } from "./checkout-recovery";
const scope = "a".repeat(64);
const other = "b".repeat(64);
const id = "123e4567-e89b-42d3-a456-426614174000";
function storage() {
  const data = new Map<string,string>();
  return { data, getItem: (k:string) => data.get(k) ?? null, setItem: (k:string,v:string) => { data.set(k,v); }, removeItem: (k:string) => { data.delete(k); } };
}
test("persists only opaque recovery data, survives remount and isolates account scope", () => {
  const s = storage();
  assert.equal(readRecovery(s, scope).kind, "empty");
  const intent = { clientRequestId:id, paymentMethod:"CASH" as const, customerId:"fixture", note:"fixture", amountPaid:"50000", snapToken:"fixture" };
  assert.equal(writeRecovery(s, scope, intent), true);
  assert.deepEqual(JSON.parse([...s.data.values()][0]), { version:1, clientRequestId:id, paymentMethod:"CASH" });
  assert.deepEqual(readRecovery(s, scope), {kind:"found", attempt:{clientRequestId:id,paymentMethod:"CASH"}});
  assert.equal(readRecovery(s, other).kind, "empty");
  assert.equal(clearRecovery(s, scope,{clientRequestId:id,paymentMethod:"CASH"}), true);
  assert.equal(readRecovery(s, scope).kind, "empty");
});
test("storage rejection and tampered markers fail closed, existing different attempt cannot be overwritten", () => {
  const s = storage();
  assert.equal(writeRecovery(s, scope, {clientRequestId:id,paymentMethod:"QRIS"}), true);
  assert.equal(writeRecovery(s, scope, {clientRequestId:"123e4567-e89b-42d3-a456-426614174001",paymentMethod:"CASH"}), false);
  assert.equal(clearRecovery(s,scope,{clientRequestId:id,paymentMethod:"CASH"}),false);
  assert.equal(readRecovery(s,scope).kind,"found");
  s.data.set([...s.data.keys()][0], '{"version":2}');
  assert.equal(readRecovery(s,scope).kind,"blocked");
  const denied = {getItem(){throw new Error("denied");},setItem(){throw new Error("denied");},removeItem(){throw new Error("denied");}};
  assert.equal(readRecovery(denied, scope).kind,"blocked");
  assert.equal(writeRecovery(denied,scope,{clientRequestId:id,paymentMethod:"CASH"}),false);
  assert.equal(clearRecovery(denied,scope,{clientRequestId:id,paymentMethod:"CASH"}),false);
});
test("only authoritative known terminal or pending statuses advance recovery",()=>{
  assert.equal(recoveryOutcome({kind:"missing"}),"manual");
  assert.equal(recoveryOutcome({kind:"missing"},true),"manual");
  assert.equal(recoveryOutcome({kind:"found",transactionId:id,status:"COMPLETED"},true),"manual");
  assert.equal(isTerminalRecoveryFailure(undefined),false);
  assert.equal(isTerminalRecoveryFailure("PENDING"),false);
  assert.equal(isTerminalRecoveryFailure("FAILED"),true);
  assert.equal(recoveryOutcome({kind:"unavailable"}),"manual");
  assert.equal(recoveryOutcome({kind:"found",transactionId:id,status:"UNKNOWN"}),"manual");
  assert.equal(recoveryOutcome({kind:"found",transactionId:id,status:"PENDING"}),"pending");
  assert.equal(recoveryOutcome({kind:"found",transactionId:id,status:"CREATING_PAYMENT"}),"pending");
  assert.equal(recoveryOutcome({kind:"found",transactionId:id,status:"COMPLETED"}),"complete");
  for (const status of ["FAILED","CANCELLED","EXPIRED","REFUNDED"]) assert.equal(recoveryOutcome({kind:"found",transactionId:id,status}),"failed");
});
