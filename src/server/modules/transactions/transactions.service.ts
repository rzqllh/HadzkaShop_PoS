import { formatTransactionCsv } from "./transactions.csv";
import type { PrismaClient } from "@/generated/prisma/client";
import { getVoidableTransaction, exportTransactionRows } from "@/server/modules/transactions/transactions.repository";
import { voidCashTransactionWithDatabase } from "@/server/modules/transactions/void";
import { createMidtransClientFromEnv, type MidtransStatus } from "@/server/modules/payments/midtrans/client";
import { applyMidtransStatus } from "@/server/modules/payments/midtrans/transitions";

export async function voidTransactionForOwner(
  db: PrismaClient, shopId: string, userId: string, transactionId: string,
  cancelPayment: (orderId: string) => Promise<MidtransStatus> = orderId => createMidtransClientFromEnv().cancel(orderId),
) {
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

      const provider = await cancelPayment(transaction.midtransOrderId);
      if (provider.order_id !== transaction.midtransOrderId) {
        throw new Error("Midtrans order ID tidak cocok.");
      }
      const reconciled = await applyMidtransStatus(db, {
        orderId: provider.order_id,
        transactionStatus: provider.transaction_status,
        transactionId: provider.transaction_id,
        grossAmount: provider.gross_amount,
        fraudStatus: provider.fraud_status,
      });
      if (reconciled.conflict || reconciled.status !== "CANCELLED") {
        throw new Error(reconciled.status === "COMPLETED"
          ? "Pembayaran sudah selesai; pengembalian dana memerlukan proses provider."
          : "Pembatalan QRIS belum terkonfirmasi. Periksa status transaksi kembali.");
      }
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

  return formatTransactionCsv(txs);
}
