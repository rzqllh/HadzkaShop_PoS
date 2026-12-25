import { Prisma, type PrismaClient } from "@/generated/prisma/client";
type Database = Pick<PrismaClient, "category" | "product" | "$transaction">;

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
    removeUnused: (shopId: string, id: string) => db.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT "id" FROM "Category" WHERE "id" = ${id} AND "shopId" = ${shopId} FOR UPDATE
      `);
      if (!locked.length) return { kind: "notFound" as const };
      // Legacy non-composite FK can contain inconsistent shop links. Never
      // delete a category if doing so would mutate another shop's product.
      const foreignReference = await tx.product.findFirst({ where: { categoryId: id, shopId: { not: shopId } }, select: { id: true } });
      if (foreignReference) return { kind: "integrityConflict" as const };
      const count = await tx.product.count({ where: { shopId, categoryId: id, isActive: true } });
      if (count > 0) return { kind: "inUse" as const, count };
      const category = await tx.category.delete({ where: { id, shopId } });
      return { kind: "deleted" as const, category };
    }),
  };
}
export type CategoryRepository = ReturnType<typeof categoryRepository>;
