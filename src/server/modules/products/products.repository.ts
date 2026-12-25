import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { adjustInventoryInTransaction } from "@/server/modules/inventory/service";
type StockChange = { userId: string; quantity: number; mode: "ADD" | "SET"; reason: string };
export function productsRepository(db: PrismaClient) {
  return {
    list: (shopId: string) => db.product.findMany({ where: { shopId, isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
    category: (shopId: string, id: string) => db.category.findFirst({ where: { shopId, id }, select: { id: true } }),
    bySku: (shopId: string, sku: string) => db.product.findUnique({ where: { shopId_sku: { shopId, sku } } }),
    otherSku: (shopId: string, sku: string, id: string) => db.product.findFirst({ where: { shopId, sku, NOT: { id } } }),
    update: (shopId: string, id: string, data: Prisma.ProductUncheckedUpdateInput) => db.product.update({ where: { shopId, id }, data }),
    lowStockRows: (shopId: string) => db.product.findMany({ where: { shopId, isActive: true }, select: { stock: true, lowStockThreshold: true } }),
    createWithStock: (shopId: string, data: Omit<Prisma.ProductUncheckedCreateInput, "shopId" | "stock">, stock: StockChange | null) =>
      db.$transaction(async tx => {
        const product = await tx.product.create({ data: { ...data, shopId, stock: 0 } });
        if (stock) await adjustInventoryInTransaction(tx, { shopId, productId: product.id, ...stock });
        return tx.product.findUniqueOrThrow({ where: { id: product.id } });
      }),
    updateWithStock: (shopId: string, id: string, data: Prisma.ProductUncheckedUpdateInput, stock: StockChange) =>
      db.$transaction(async tx => {
        await tx.product.update({ where: { id, shopId }, data });
        await adjustInventoryInTransaction(tx, { shopId, productId: id, ...stock });
      }),
  };
}
export type ProductsRepository = ReturnType<typeof productsRepository>;
