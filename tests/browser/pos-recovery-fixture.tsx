import { createRoot } from "react-dom/client";
import { POSTerminal } from "../../src/features/pos";
import type { CheckoutInput, CheckoutActionResult, RecoveryAttempt, RecoveryResult } from "../../src/types/checkout";

const scope = new URLSearchParams(location.search).get("scope") ?? "a".repeat(64);
async function submit(input: CheckoutInput): Promise<CheckoutActionResult> {
  const response = await fetch("/fixture-api/submit", {method:"POST", body:JSON.stringify(input)});
  const result = await response.json() as CheckoutActionResult;
  if (new URLSearchParams(location.search).has("hold")) {
    await new Promise<void>(resolve => { Object.assign(window, {fixtureRelease: resolve}); });
  }
  return result;
}
async function recover(input: RecoveryAttempt, account: string): Promise<RecoveryResult> {
  const response = await fetch("/fixture-api/recover", {method:"POST", body:JSON.stringify({...input,scope:account})});
  return await response.json() as RecoveryResult;
}
createRoot(document.getElementById("root")!).render(
  <POSTerminal
    shop={{name:"Fixture", taxRate:0, currency:"IDR", lowStockThreshold:1}}
    products={[{id:"123e4567-e89b-42d3-a456-426614174000",name:"Fixture item",sku:"FIX",price:10000,costPrice:null,stock:10,lowStockThreshold:null,imageUrl:null,category:null}]}
    categories={[]} customers={[]} cashierName="Fixture" cashierRole="CASHIER"
    qrisEnabled qrisDisabledReason=""
    submitTransactionAction={submit} recoverCheckoutAction={recover} recoveryScope={scope}
  />
);
