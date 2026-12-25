import type { PrismaClient } from "@/generated/prisma/client";
export async function lookupCopilotProduct(db: Pick<PrismaClient, "product">, shopId: string, rawQuery: string) {
  const query = rawQuery.trim();
  if (!query || query.length > 120) return { kind: "notFound" as const };
  const exactSku = await db.product.findUnique({ where: { shopId_sku: { shopId, sku: query } } });
  if (exactSku) return exactSku.isActive ? { kind: "match" as const, product: exactSku } : { kind: "notFound" as const };
  const base = { shopId, isActive: true };
  const classify = (products: Awaited<ReturnType<PrismaClient["product"]["findMany"]>>) =>
    products.length === 1 ? { kind: "match" as const, product: products[0]! } :
      products.length ? { kind: "ambiguous" as const, matches: products.map(({ name, sku }) => ({ name, sku })) } : { kind: "notFound" as const };
  const skuMatches = await db.product.findMany({ where: { ...base, sku: { equals: query, mode: "insensitive" } }, take: 5, orderBy: { sku: "asc" } });
  if (skuMatches.length) return classify(skuMatches);
  const names = await db.product.findMany({ where: { ...base, name: { equals: query, mode: "insensitive" } }, take: 5, orderBy: { sku: "asc" } });
  if (names.length) return classify(names);
  return classify(await db.product.findMany({ where: { ...base, OR: [
    { name: { contains: query, mode: "insensitive" } }, { sku: { contains: query, mode: "insensitive" } },
  ] }, take: 5, orderBy: { sku: "asc" } }));
}
export function loadCopilotSales(db: PrismaClient, shopId: string, today: Date) {
  return db.transaction.findMany({
    where: { shopId, businessDate: today, status: "COMPLETED" }, include: { items: true },
  });
}
export async function loadCopilotContext(db: PrismaClient, shopId: string, today: Date, includeSales = true) {
  const [productCount, salesCount, lowStockCount] = await Promise.all([
    db.product.count({ where: { shopId, isActive: true } }),
    includeSales ? db.transaction.count({ where: { shopId, businessDate: today, status: "COMPLETED" } }) : Promise.resolve(null),
    db.product.count({ where: { shopId, isActive: true, stock: { lt: 5 } } }),
  ]);
  return { productCount, salesCount, lowStockCount };
}
