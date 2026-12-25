import type { CheckoutItem } from "@/types/checkout";
export { checkoutInputSchema } from "@/types/checkout";
export type { CheckoutInput, CheckoutItem } from "@/types/checkout";

export function aggregateCheckoutItems(items: CheckoutItem[]) {
  const quantities = new Map<string, number>();

  for (const item of items) {
    const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity > 2_147_483_647) {
      throw new Error("Jumlah produk melampaui batas yang didukung");
    }
    quantities.set(item.productId, quantity);
  }

  return [...quantities]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
}
