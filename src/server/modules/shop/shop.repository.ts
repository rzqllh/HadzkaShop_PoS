import type { PrismaClient } from "@/generated/prisma/client";
import type { ShopSettings } from "./shop.schema";
export const shopRepository = (db: Pick<PrismaClient, "shop">) => ({
  find: (shopId: string) => db.shop.findUnique({ where: { id: shopId } }),
  update: (shopId: string, input: ShopSettings) => db.shop.update({ where: { id: shopId }, data: input }),
});

export function readShopTimeZone(db: Pick<PrismaClient, "shop">, shopId: string) {
  return db.shop.findUniqueOrThrow({ where: { id: shopId }, select: { timeZone: true } });
}
