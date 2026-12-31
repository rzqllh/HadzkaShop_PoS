"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import type { RecoveryAttempt, RecoveryResult } from "@/types/checkout";
import { findCheckoutAttempt } from "@/server/modules/checkout/pos.repository";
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

const recoverySchema = z.object({ clientRequestId:z.string().uuid(), paymentMethod:z.enum(["CASH","QRIS"]) }).strict();
export async function recoverCheckoutAttempt(input: RecoveryAttempt, scope: string): Promise<RecoveryResult> {
  const session = await auth();
  if (!session?.user || session.user.role === "DEVELOPER") return {kind:"unavailable"};
  const expectedScope = createHash("sha256").update(JSON.stringify([session.user.shopId, session.user.id])).digest("hex");
  if (scope !== expectedScope) return {kind:"unavailable"};
  const parsed = recoverySchema.safeParse(input);
  if (!parsed.success) return {kind:"unavailable"};
  const stored = await findCheckoutAttempt(prisma, session.user.shopId, session.user.id, parsed.data.clientRequestId, parsed.data.paymentMethod);
  if (!stored) return {kind:"missing"};
  return {kind:"found", transactionId:stored.id, status:stored.status};
}
