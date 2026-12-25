import type { PrismaClient } from "@/generated/prisma/client";
type Database = Pick<PrismaClient, "category" | "product">;

export function categoryRepository(db: Database) {
  return {
    list: (shopId: string) => db.category.findMany({
      where: { shopId }, orderBy: { sortOrder: "asc" },
    }),
    highest: (shopId: string) => db.category.findFirst({
      where: { shopId }, orderBy: { sortOrder: "desc" },
    }),
    create: (shopId: string, data: { name: string; sortOrder: number }) =>
      db.category.create({ data: { shopId, ...data } }),
    update: (shopId: string, id: string, data: { name: string; sortOrder?: number }) =>
      db.category.update({ where: { id, shopId }, data }),
    remove: (shopId: string, id: string) => db.category.delete({ where: { id, shopId } }),
    countActiveProducts: (id: string) =>
      db.product.count({ where: { categoryId: id, isActive: true } }),
  };
}
export type CategoryRepository = ReturnType<typeof categoryRepository>;
