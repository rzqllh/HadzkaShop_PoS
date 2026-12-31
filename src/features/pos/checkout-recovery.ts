import type { RecoveryAttempt, RecoveryResult } from "@/types/checkout";
type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const key = (scope: string) => "hadzka.checkout.recovery.v1:" + scope;
const opaqueId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function valid(value: unknown): value is RecoveryAttempt {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<RecoveryAttempt>;
  return typeof v.clientRequestId === "string" && opaqueId.test(v.clientRequestId) && (v.paymentMethod === "CASH" || v.paymentMethod === "QRIS");
}
export function readRecovery(storage: StorageAccess, scope: string): {kind:"empty"|"blocked"} | {kind:"found";attempt:RecoveryAttempt} {
  try {
    const raw = storage.getItem(key(scope));
    if (raw === null) return {kind:"empty"};
    const value: unknown = JSON.parse(raw);
    if (!valid(value) || !("version" in value) || value.version !== 1 || Object.keys(value).length !== 3) return {kind:"blocked"};
    return {kind:"found",attempt:{clientRequestId:value.clientRequestId,paymentMethod:value.paymentMethod}};
  } catch { return {kind:"blocked"}; }
}
export function writeRecovery(storage: StorageAccess, scope:string, attempt:RecoveryAttempt): boolean {
  if (!valid(attempt)) return false;
  try {
    const previous = readRecovery(storage, scope);
    if (previous.kind === "blocked" || (previous.kind === "found" && (previous.attempt.clientRequestId !== attempt.clientRequestId || previous.attempt.paymentMethod !== attempt.paymentMethod))) return false;
    storage.setItem(key(scope),JSON.stringify({version:1,clientRequestId:attempt.clientRequestId,paymentMethod:attempt.paymentMethod}));
    const current = readRecovery(storage, scope);
    return current.kind === "found" && current.attempt.clientRequestId === attempt.clientRequestId && current.attempt.paymentMethod === attempt.paymentMethod;
  } catch { return false; }
}
export function clearRecovery(storage: StorageAccess, scope:string, expected:RecoveryAttempt): boolean {
  try {
    const current = readRecovery(storage, scope);
    if (current.kind === "empty") return true;
    if (current.kind !== "found" || current.attempt.clientRequestId !== expected.clientRequestId || current.attempt.paymentMethod !== expected.paymentMethod) return false;
    storage.removeItem(key(scope));
    return storage.getItem(key(scope)) === null;
  } catch { return false; }
}
export function isTerminalRecoveryFailure(status: string | undefined) {
  return ["FAILED","CANCELLED","EXPIRED","REFUNDED"].includes(status ?? "");
}
export function recoveryOutcome(result:RecoveryResult, submitInFlight = false) {
  if (submitInFlight || result.kind !== "found") return "manual";
  if (result.status === "COMPLETED") return "complete";
  if (["CREATING_PAYMENT","PENDING"].includes(result.status)) return "pending";
  if (isTerminalRecoveryFailure(result.status)) return "failed";
  return "manual";
}
