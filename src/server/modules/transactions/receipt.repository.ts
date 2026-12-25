import type { PrismaClient } from "@/generated/prisma/client";
export function getReceipt(db: PrismaClient, shopId: string, id: string) {
  return db.transaction.findUnique({
    where: {
      id,
      shopId: shopId,
    },
    include: {
      items: true,
      cashier: {
        select: { name: true },
      },
      shop: {
        select: {
          name: true,
          address: true,
          phone: true,
          receiptHeader: true,
          receiptFooter: true,
        }
      }
    },
  });

}
