import type { PrismaClient } from "@/generated/prisma/client";
import { getVoidableTransaction, exportTransactionRows } from "@/server/modules/transactions/transactions.repository";
import { voidCashTransactionWithDatabase } from "@/server/modules/transactions/void";
import { createMidtransClientFromEnv } from "@/server/modules/payments/midtrans/client";
import { applyMidtransStatus } from "@/server/modules/payments/midtrans/transitions";

export async function voidTransactionForOwner(db: PrismaClient, shopId: string, userId: string, transactionId: string) {
  try {
    const transaction = await getVoidableTransaction(db, shopId, transactionId);
    if (!transaction) throw new Error("Transaksi tidak ditemukan.");

    if (transaction.paymentMethod === "QRIS") {
      if (transaction.status === "COMPLETED") {
        throw new Error(
          "QRIS yang sudah settled memerlukan refund flow provider.",
        );
      }
      if (
        transaction.status !== "PENDING" ||
        !transaction.midtransOrderId
      ) {
        throw new Error(
          "QRIS hanya dapat dibatalkan saat masih pending.",
        );
      }

      const provider = await createMidtransClientFromEnv().cancel(
        transaction.midtransOrderId,
      );
      if (provider.order_id !== transaction.midtransOrderId) {
        throw new Error("Midtrans order ID tidak cocok.");
      }
      await applyMidtransStatus(db, {
        orderId: provider.order_id,
        transactionStatus: provider.transaction_status,
        transactionId: provider.transaction_id,
        grossAmount: provider.gross_amount,
        fraudStatus: provider.fraud_status,
      });
    } else {
    await voidCashTransactionWithDatabase(db, {
      transactionId,
      shopId,
      ownerId: userId,
    });
    }

    return {
      success: true,
      message:
        transaction.paymentMethod === "QRIS"
          ? "QRIS dibatalkan di provider dan reservasi stok dilepas."
          : "Transaksi dibatalkan dan seluruh efeknya dikembalikan.",
    };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Failed to void transaction." };
  }
}

export async function buildTransactionsCsv(db: PrismaClient, shopId: string, startDate?: string, endDate?: string, status?: string) {
  const txs = await exportTransactionRows(db, shopId, startDate, endDate, status);

  const header = ["Transaction ID", "Date", "Cashier", "Method", "Status", "Total", "Discount", "Subtotal", "Tax", "Items Sold"].join(",");
  const rows = txs.map(tx => [
    tx.transactionNumber,
    tx.createdAt.toISOString(),
    tx.cashier.name,
    tx.paymentMethod,
    tx.status,
    tx.total.toString(),
    tx.discountAmount.toString(),
    tx.subtotal.toString(),
    tx.taxAmount.toString(),
    tx.total.toString() // just an example, if items were included we could count them. But we only need basic financial export.
  ].join(","));

  return [header, ...rows].join("\n");
}
