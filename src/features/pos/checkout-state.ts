import type { CheckoutActionResult } from "@/types/checkout";
export function checkoutOutcome(result: CheckoutActionResult) {
  if (result.status === "COMPLETED" && result.success) return "complete" as const;
  if (result.transactionId && ["CREATING_PAYMENT", "PENDING"].includes(result.status ?? "")) return "pending" as const;
  return result.retryRequired || result.success ? "uncertain" as const : "failed" as const;
}
export function posPreview(input: { lines: { price: number; qty: number }[]; discount: number; taxRate: number; shipping: number; cash: number }) {
  const subtotal = input.lines.reduce((sum, line) => sum + Math.round(line.price) * line.qty, 0);
  const discount = Math.round(Math.max(0, Math.min(subtotal, input.discount)));
  const rateBasisPoints = Math.round(Math.max(0, Math.min(100, input.taxRate)) * 100);
  const taxRate = rateBasisPoints / 100;
  const taxAmount = Math.floor(((subtotal - discount) * rateBasisPoints + 5000) / 10000);
  const shipping = Math.round(Math.max(0, input.shipping));
  const total = subtotal - discount + taxAmount + shipping;
  return { subtotal, discount, taxRate, taxAmount, shipping, total, changeDue: Math.round(input.cash) - total };
}
