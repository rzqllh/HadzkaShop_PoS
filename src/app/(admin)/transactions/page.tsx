import { auth } from "@/auth";
import { prisma } from "@/server/db";
import { redirect } from "next/navigation";
import { TransactionsClient } from "@/features/transactions";
import { voidTransaction, exportTransactionsCsv } from "./actions";
import { listTransactions } from "@/server/modules/transactions/transactions.repository";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; startDate?: string; endDate?: string; status?: string }>;
}) {
  const session = await auth();
  if (session?.user?.role !== "OWNER") redirect("/pos");

  const { transactions, totalCount, page, pageSize } = await listTransactions(prisma, session.user.shopId, await searchParams);

  return (
    <div className="p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Riwayat transaksi</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Lihat rincian penjualan, saring riwayat, atau ekspor laporan.
          </p>
        </div>
      </div>

      <TransactionsClient
        voidTransactionAction={voidTransaction}
        exportTransactionsCsvAction={exportTransactionsCsv}
        transactions={transactions.map((t) => ({
          ...t,
          subtotal: Number(t.subtotal),
          discountAmount: Number(t.discountAmount),
          taxRate: Number(t.taxRate),
          taxAmount: Number(t.taxAmount),
          shippingCost: Number(t.shippingCost),
          total: Number(t.total),
          amountPaid: Number(t.amountPaid),
          changeDue: Number(t.changeDue),
          items: t.items.map((i) => ({
            ...i,
            unitPrice: Number(i.unitPrice),
            subtotal: Number(i.subtotal),
          })),
        }))}
        totalCount={totalCount}
        currentPage={page}
        pageSize={pageSize}
      />
    </div>
  );
}
