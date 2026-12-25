import type { PrismaClient } from "@/generated/prisma/client";
export function getPosCatalog(db: PrismaClient, shopId: string) {
  return Promise.all([
    db.shop.findUnique({
      where: { id: shopId },
      select: { name: true, taxRate: true, currency: true, lowStockThreshold: true },
    }),
    db.product.findMany({
      where: { shopId, isActive: true },
      include: { category: { select: { id: true, name: true } } },
      orderBy: { name: "asc" },
    }),
    db.category.findMany({
      where: { shopId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.customer.findMany({
      where: { shopId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true, loyaltyPoints: true },
    }),
  ]);

}

export function loadCheckoutPayment(db: PrismaClient, shopId: string, transactionId: string) {
      return db.transaction.findFirst({
        where: {
          id: transactionId,
          shopId: shopId,
          paymentMethod: "QRIS",
        },
        select: { midtransSnapToken: true, status: true },
      });
}

export function recoverCheckoutPayment(db: PrismaClient, shopId: string, transactionId: string) {
          return db.transaction.findUniqueOrThrow({
            where: { id: transactionId, shopId },
            select: { midtransSnapToken: true, status: true },
          });
}

export function findCheckoutAttempt(db: PrismaClient, shopId: string, cashierId: string, clientRequestId: string, paymentMethod: "CASH" | "QRIS") {
  return db.transaction.findFirst({
    where: { shopId, cashierId, clientRequestId, paymentMethod },
    select: { id: true, transactionNumber: true, status: true, total: true, midtransSnapToken: true },
  });
}
