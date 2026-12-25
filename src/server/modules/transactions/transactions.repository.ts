import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { parseListFilters, parseExportFilters, type TransactionFilters } from "./transactions.schema";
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

  if (params.startDate || params.endDate) {
    where.createdAt = {};
    if (params.startDate) {
      const start = new Date(params.startDate);
      if (!isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        where.createdAt.gte = start;
      }
    }
    if (params.endDate) {
      const end = new Date(params.endDate);
      if (!isNaN(end.getTime())) {
        end.setHours(0, 0, 0, 0);
        end.setDate(end.getDate() + 1);
        where.createdAt.lt = end;
      }
    }
  }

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
  startDate = filters.startDate;
  endDate = filters.endDate;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        where.createdAt.gte = start;
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        end.setHours(0, 0, 0, 0);
        end.setDate(end.getDate() + 1);
        where.createdAt.lt = end;
      }
    }
  }

  return await db.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { cashier: true }
  });

}
