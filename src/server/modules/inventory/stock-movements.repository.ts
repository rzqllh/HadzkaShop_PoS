import type { PrismaClient } from "@/generated/prisma/client";
import type { StockMovementsInput } from "./stock-movements.schema";
export async function getStockMovements(db: Pick<PrismaClient, "stockMovement">, shopId: string, input: StockMovementsInput) {
      const where = {
        shopId: shopId,
        ...(input.type && { type: input.type }),
        ...(input.productId && { productId: input.productId }),
      };

      const [items, total] = await Promise.all([
        db.stockMovement.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
          include: {
            user: { select: { name: true } },
            product: { select: { name: true, sku: true } },
          },
        }),
        db.stockMovement.count({ where }),
      ]);

      return { items, total };
}
