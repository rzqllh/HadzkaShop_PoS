import { loadCheckoutPayment, recoverCheckoutPayment, findCheckoutAttempt } from "@/server/modules/checkout/pos.repository";
import type { PrismaClient } from "@/generated/prisma/client";
import { checkoutWithDatabase, CheckoutIntentConflict } from "@/server/modules/checkout/service";
import type { CheckoutInput, CheckoutActionResult } from "@/types/checkout";
import {
  createMidtransClientFromEnv,
  MidtransHttpError,
} from "@/server/modules/payments/midtrans/client";
import {
  applyMidtransStatus,
  markPaymentCreationFailed,
  markPaymentPending,
} from "@/server/modules/payments/midtrans/transitions";

export async function submitCheckout(db: PrismaClient, actor: { shopId: string; userId: string }, input: CheckoutInput, qrisEnabled: boolean): Promise<CheckoutActionResult> {
  if (input.paymentMethod === "QRIS" && !qrisEnabled) {
    return {
      success: false,
      message: "QRIS belum tersedia sampai konfigurasi pembayaran diverifikasi.",
    };
  }

  try {
    const result = await checkoutWithDatabase(
      db,
      {
        shopId: actor.shopId,
        userId: actor.userId,
      },
      input,
    );

    let snapToken: string | undefined;
    let status = result.status;
    if (input.paymentMethod === "QRIS") {
      const stored = await loadCheckoutPayment(db, actor.shopId, result.transactionId);
      if (!stored) throw new Error("Transaksi QRIS tidak ditemukan");

      if (!result.reused && stored.status === "CREATING_PAYMENT") {
        const client = createMidtransClientFromEnv();
        let providerFailure: unknown;
        let provider:
          | Awaited<ReturnType<typeof client.createSnapQrisToken>>
          | undefined;
        try {
          provider = await client.createSnapQrisToken({
            orderId: result.transactionId,
            grossAmount: Number(result.total),
          });
        } catch (creationError) {
          providerFailure = creationError;
          try {
            const recovered = await client.getStatus(result.transactionId);
            if (recovered.order_id !== result.transactionId) {
              throw new Error("Midtrans order ID tidak cocok");
            }
            const providerStatus = ["pending", "authorize"].includes(
              recovered.transaction_status,
            )
              ? await client.cancel(result.transactionId)
              : recovered;
            if (providerStatus.order_id !== result.transactionId) {
              throw new Error("Midtrans order ID tidak cocok");
            }
            await applyMidtransStatus(db, {
              orderId: providerStatus.order_id,
              transactionStatus: providerStatus.transaction_status,
              transactionId: providerStatus.transaction_id,
              grossAmount: providerStatus.gross_amount,
              fraudStatus: providerStatus.fraud_status,
            });
          } catch (recoveryError) {
            if (
              recoveryError instanceof MidtransHttpError &&
              recoveryError.httpStatus === 404
            ) {
              await markPaymentCreationFailed(db, result.transactionId);
            } else {
              console.error("midtrans_creation_recovery_deferred", {
                transactionId: result.transactionId,
                shopId: actor.shopId,
                providerOrderId: result.transactionId,
                error:
                  recoveryError instanceof Error
                    ? recoveryError.message
                    : "unknown",
              });
            }
          }
        }

        if (provider) {
          try {
            const pending = await markPaymentPending(db, {
              transactionId: result.transactionId,
              snapToken: provider.token,
              expiresAt: new Date(Date.now() + 15 * 60_000),
            });
            snapToken = provider.token;
            status = pending.status;
          } catch (persistenceError) {
            providerFailure = persistenceError;
            try {
              const cancelled = await client.cancel(result.transactionId);
              if (cancelled.order_id !== result.transactionId) {
                throw new Error("Midtrans order ID tidak cocok");
              }
              await applyMidtransStatus(db, {
                orderId: cancelled.order_id,
                transactionStatus: cancelled.transaction_status,
                transactionId: cancelled.transaction_id,
                grossAmount: cancelled.gross_amount,
                fraudStatus: cancelled.fraud_status,
              });
            } catch (compensationError) {
              console.error("midtrans_creation_compensation_deferred", {
                transactionId: result.transactionId,
                shopId: actor.shopId,
                providerOrderId: result.transactionId,
                error:
                  compensationError instanceof Error
                    ? compensationError.message
                    : "unknown",
              });
            }
          }
        }

        if (providerFailure) {
          console.error("midtrans_creation_incomplete", {
            transactionId: result.transactionId,
            shopId: actor.shopId,
            providerOrderId: result.transactionId,
            error:
              providerFailure instanceof Error
                ? providerFailure.message
                : "unknown",
          });
          const recovered = await recoverCheckoutPayment(db, actor.shopId, result.transactionId);
          snapToken = recovered.midtransSnapToken ?? undefined;
          status = recovered.status;
        }
      } else {
        snapToken = stored.midtransSnapToken ?? undefined;
        status = stored.status;
      }
    }

    console.info("checkout_created", {
      transactionId: result.transactionId,
      shopId: actor.shopId,
      status,
      reused: result.reused,
    });

    const success = ["COMPLETED", "CREATING_PAYMENT", "PENDING"].includes(
      status,
    );
    return {
      success,
      message:
        status === "COMPLETED"
          ? "Transaksi berhasil diselesaikan."
          : status === "PENDING"
            ? "Menunggu pembayaran QRIS."
            : status === "CREATING_PAYMENT"
              ? "Pembayaran sedang direkonsiliasi."
              : "Pembayaran gagal atau dibatalkan. Reservasi stok sudah dilepas.",
      transactionId: result.transactionId,
      transactionNumber: result.transactionNumber,
      status,
      total: result.total,
      snapToken,
    };
  } catch (error) {
    console.error("checkout_failed", {
      shopId: actor.shopId,
      error: error instanceof Error ? error.message : "unknown",
    });
    const message = error instanceof Error ? error.message : "Transaksi gagal diproses.";
    if (error instanceof CheckoutIntentConflict) return { success: false, message };
    // A response may be lost after commit. Confirm the scoped persisted attempt
    // before telling the cashier to change the cart or issue a new request ID.
    try {
      const stored = await findCheckoutAttempt(db, actor.shopId, actor.userId, input.clientRequestId, input.paymentMethod);
      if (stored) return {
        success: ["COMPLETED", "CREATING_PAYMENT", "PENDING"].includes(stored.status),
        message: stored.status === "COMPLETED" ? "Transaksi berhasil diselesaikan." :
          ["CREATING_PAYMENT", "PENDING"].includes(stored.status) ? "Menunggu pembayaran terverifikasi." : message,
        transactionId: stored.id, transactionNumber: stored.transactionNumber, status: stored.status,
        total: stored.total.toFixed(0), snapToken: stored.midtransSnapToken ?? undefined,
      };
      return { success: false, message };
    } catch {
      return { success: false, retryRequired: true, message: "Status pembayaran belum diketahui. Coba lagi dengan transaksi yang sama." };
    }
  }
}
