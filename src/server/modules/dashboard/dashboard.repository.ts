import type { PrismaClient } from "@/generated/prisma/client";
export function loadDashboardRows(db: PrismaClient, shopId: string, today: Date, sevenDaysAgo: Date) {
  return Promise.all([
    db.product.count({ where: { shopId, isActive: true } }),
    db.transaction.count({
      where: { shopId, status: "COMPLETED", businessDate: today },
    }),

    db.transaction.aggregate({
      where: { shopId, status: "COMPLETED", businessDate: today },
      _sum: { total: true },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { cashier: { select: { name: true } } },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED", businessDate: { gte: sevenDaysAgo, lte: today } },
      select: { total: true, businessDate: true },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED", businessDate: today },
      select: {
        subtotal: true,
        discountAmount: true,
        items: {
          select: {
            costPrice: true,
            quantity: true,
            subtotal: true,
            productId: true,
            productName: true
          }
        }
      }
    })
  ]);

}
