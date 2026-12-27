"use server";

import { auth } from "@/auth";
import { prisma } from "@/server/db";
import { checkoutInputSchema, type CheckoutInput, type CheckoutActionResult } from "@/types/checkout";
import { qrisEnabled } from "@/server/config/features";
import { submitCheckout } from "@/server/modules/checkout/submit.service";

export async function submitTransaction(input: CheckoutInput): Promise<CheckoutActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role === "DEVELOPER") return { success: false, message: "Sesi tidak valid. Silakan login ulang." };
  const parsed = checkoutInputSchema.safeParse(input);
  if (!parsed.success) return { success: false, message: "Input transaksi tidak valid." };
  return submitCheckout(prisma, { shopId: session.user.shopId, userId: session.user.id }, parsed.data, qrisEnabled);
}
