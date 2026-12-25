"use server";
import { z } from "zod";
import { prisma } from "@/server/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { voidTransactionForOwner, buildTransactionsCsv } from "@/server/modules/transactions/transactions.service";

export async function voidTransaction(transactionId: string) {
  if (!z.string().min(1).safeParse(transactionId).success) return { success: false, message: "Transaksi tidak ditemukan." };
  const session = await auth();
  if (session?.user?.role !== "OWNER") return { success: false, message: "Unauthorized. Only owners can void transactions." };
  const result = await voidTransactionForOwner(prisma, session.user.shopId, session.user.id, transactionId);
  // A failed cancellation may still reconcile a provider settlement. Refresh both views.
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return result;
}

export async function exportTransactionsCsv(startDate?: string, endDate?: string, status?: string) {
  const session = await auth();
  if (session?.user?.role !== "OWNER") throw new Error("Unauthorized");
  return buildTransactionsCsv(prisma, session.user.shopId, startDate, endDate, status);
}
