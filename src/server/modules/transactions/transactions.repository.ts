import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { parseListFilters, parseExportFilters, transactionBusinessDateRange, type TransactionFilters } from "./transactions.schema";
export async function listTransactions(db: PrismaClient, shopId: string, input: TransactionFilters) {
  const params = parseListFilters(input);
  const page = params.page;
  const pageSize = 25;

  const where: Prisma.TransactionWhereInput = {
    shopId: shopId,
  };

  if (params.status) {
    where.status = params.status;
  }

  const dateRange = transactionBusinessDateRange(params.startDate, params.endDate);
  if (dateRange) where.businessDate = dateRange;

  const [transactions, totalCount] = await Promise.all([
    db.transaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        cashier: { select: { name: true } },
        items: true,
      },
    }),
    db.transaction.count({ where }),
  ]);

  return { transactions, totalCount, page, pageSize };
}

export function getTransactionStatus(db: PrismaClient, shopId: string, id: string) {
  return db.transaction.findFirst({
    where: { id, shopId: shopId },
    select: {
      id: true,
      status: true,
      paymentMethod: true,
      midtransOrderId: true,
      midtransSnapToken: true,
      paymentExpiresAt: true,
    },
  });
}

export function getVoidableTransaction(db: PrismaClient, shopId: string, transactionId: string) {
    return db.transaction.findFirst({
      where: { id: transactionId, shopId },
      select: {
        paymentMethod: true,
        status: true,
        midtransOrderId: true,
      },
    });
}

export async function exportTransactionRows(db: PrismaClient, shopId: string, startDate?: string, endDate?: string, status?: string) {
  const filters = parseExportFilters({ startDate, endDate, status });
  const where: Prisma.TransactionWhereInput = { shopId };
  if (filters.status) where.status = filters.status;
  const dateRange = transactionBusinessDateRange(filters.startDate, filters.endDate);
  if (dateRange) where.businessDate = dateRange;

  return await db.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { cashier: true, items: { select: { quantity: true } } }
  });

}
