import type { PrismaClient } from "@/generated/prisma/client";
export function lookupCopilotProduct(db: PrismaClient, shopId: string, query: string) {
  return db.product.findFirst({ where: { shopId, OR: [
    { name: { contains: query, mode: "insensitive" } },
    { sku: { contains: query, mode: "insensitive" } },
  ] } });
}
export function loadCopilotSales(db: PrismaClient, shopId: string, today: Date) {
  return db.transaction.findMany({
    where: { shopId, createdAt: { gte: today }, status: "COMPLETED" }, include: { items: true },
  });
}
export async function loadCopilotContext(db: PrismaClient, shopId: string, today: Date) {
  const [productCount, salesCount, lowStockCount] = await Promise.all([
    db.product.count({ where: { shopId } }),
    db.transaction.count({ where: { shopId, createdAt: { gte: today } } }),
    db.product.count({ where: { shopId, stock: { lt: 5 } } }),
  ]);
  return { productCount, salesCount, lowStockCount };
}
