import type { PrismaClient } from "@/generated/prisma/client";
export function loadDashboardRows(db: PrismaClient, shopId: string, today: Date, sevenDaysAgo: Date) {
  return Promise.all([
    db.product.count({ where: { shopId, isActive: true } }),
    db.transaction.count({
      where: { shopId, status: "COMPLETED", createdAt: { gte: today } },
    }),

    db.transaction.aggregate({
      where: { shopId, status: "COMPLETED", createdAt: { gte: today } },
      _sum: { total: true },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { cashier: { select: { name: true } } },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED", createdAt: { gte: sevenDaysAgo } },
      select: { total: true, createdAt: true },
    }),
    db.transaction.findMany({
      where: { shopId, status: "COMPLETED", createdAt: { gte: today } },
      select: {
        subtotal: true,
        discountAmount: true,
        items: {
          select: {
            costPrice: true,
            quantity: true,
            subtotal: true,
            product: { select: { name: true } }
          }
        }
      }
    })
  ]);

}
