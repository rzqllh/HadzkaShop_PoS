"use client";

import React, { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable, Column } from "@/components/ui/data-table";
import { toast } from "@/lib/toast";
import { changeFilter, datePreset, filterDate } from "../filters";

type Transaction = {
  id: string;
  transactionNumber: string;
  status: string;
  paymentMethod: string;
  total: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  amountPaid: number;
  changeDue: number;
  note: string | null;
  createdAt: Date;
  cashier: { name: string };
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
};

type Props = {
  transactions: Transaction[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  voidTransactionAction: (id: string) => Promise<{ success: boolean; message: string }>;
  exportTransactionsCsvAction: (startDate?: string, endDate?: string, status?: string) => Promise<string>;
};

function formatIDR(n: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

function formatDate(d: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit"
  }).format(new Date(d));
}

export function TransactionsClient({ transactions, totalCount, currentPage, pageSize, voidTransactionAction, exportTransactionsCsvAction }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isVoiding, setIsVoiding] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);

  const statusLabels: Record<string, string> = { COMPLETED: "Selesai", PENDING: "Menunggu pembayaran", CREATING_PAYMENT: "Menyiapkan pembayaran", FAILED: "Gagal", CANCELLED: "Dibatalkan", EXPIRED: "Kedaluwarsa" };
  const paymentLabel = (method: string) => method === "CASH" ? "Tunai" : method;
  const voidTarget = transactions.find(tx => tx.id === voidTargetId);
  const hasFilters = Boolean(searchParams.get("startDate") || searchParams.get("endDate") || (searchParams.get("status") && searchParams.get("status") !== "ALL"));
  const selectedStatus = searchParams.get("status") || "ALL";
  const columns: Column<Transaction>[] = [
    { header: "No", className: "hidden md:table-cell w-[50px] text-center", cell: (_, idx) => <span className="font-medium text-center block">{idx + 1}</span> },
    { header: "No. transaksi", className: "transaction-reference font-medium", cell: (tx) => <Button variant="ghost" size="sm" className="transaction-reference-button" aria-expanded={expandedId === tx.id} aria-label={`Detail transaksi ${tx.transactionNumber}`} onClick={e => { e.stopPropagation(); setExpandedId(expandedId === tx.id ? null : tx.id); }}><span>{tx.transactionNumber}</span><span className="md:hidden text-xs text-muted-foreground">{formatDate(tx.createdAt)}</span><span className="text-xs text-muted-foreground">{expandedId === tx.id ? "Tutup" : "Detail"}</span></Button> },
    { header: "Tanggal", className: "hidden md:table-cell whitespace-nowrap text-muted-foreground", cell: (tx) => formatDate(tx.createdAt) },
    { header: "Kasir", className: "hidden md:table-cell whitespace-nowrap text-muted-foreground", cell: (tx) => tx.cashier.name },
    { header: "Barang", className: "hidden md:table-cell whitespace-nowrap text-center font-medium", cell: (tx) => tx.items.reduce((acc, item) => acc + item.quantity, 0) },
    { header: "Pembayaran", className: "hidden md:table-cell whitespace-nowrap text-center", cell: (tx) => <div className="flex justify-center"><Badge variant="secondary" className="font-medium">{paymentLabel(tx.paymentMethod)}</Badge></div> },
    { 
      header: "Status", 
      className: "transaction-status text-center",
      cell: (tx) => (
        <div className="flex justify-center">
          <Badge
            variant={tx.status === "COMPLETED" ? "default" : ["CANCELLED","FAILED","EXPIRED"].includes(tx.status) ? "destructive" : "outline"}
            className={tx.status === "COMPLETED" ? "bg-success/10 text-success hover:bg-success/20 border-transparent shadow-none" : ["CANCELLED","FAILED","EXPIRED"].includes(tx.status) ? "bg-destructive/10 text-destructive hover:bg-destructive/20 border-transparent shadow-none" : "bg-warning/10 text-warning hover:bg-warning/20 border-transparent shadow-none"}
          >
            <span className="hidden md:inline">{statusLabels[tx.status] ?? "Status tidak dikenal"}</span>
            <span className="md:hidden" aria-label={statusLabels[tx.status] ?? "Status tidak dikenal"}>{tx.status === "PENDING" ? "Menunggu" : tx.status === "CREATING_PAYMENT" ? "Disiapkan" : statusLabels[tx.status] ?? "Tidak dikenal"}</span>
          </Badge>
        </div>
      )
    },
    { header: "Total", className: "transaction-amount text-right font-price font-semibold", cell: (tx) => formatIDR(tx.total) },
  ];

  function updateFilter(key: "page" | "startDate" | "endDate" | "status", value: string | null | undefined) {
    router.push(`?${changeFilter(searchParams, key, value).toString()}`);
  }

  function setPreset(days: 1 | 7 | 30) {
    const { startDate, endDate } = datePreset(days);
    const params = changeFilter(searchParams, "startDate", startDate);
    params.set("endDate", endDate);
    router.push(`?${params.toString()}`);
  }

  function openVoidDialog(id: string) {
    setVoidTargetId(id);
    setVoidDialogOpen(true);
  }

  async function confirmVoid() {
    if (!voidTargetId) return;
    setIsVoiding(voidTargetId);
    const id = voidTargetId;
    setVoidDialogOpen(false);

    try {
      const res = await voidTransactionAction(id);
      if (!res.success) toast.error(res.message);
      else toast.success(res.message);
    } catch {
      toast.error("Transaksi belum dapat dibatalkan. Coba lagi.");
    } finally {
      setIsVoiding(null);
    }
  }

  async function handleExport() {
    setIsExporting(true);
    try {
      const csv = await exportTransactionsCsvAction(
        searchParams.get("startDate") || undefined,
        searchParams.get("endDate") || undefined,
        searchParams.get("status") || undefined
      );
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `transactions_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Ekspor belum berhasil. Coba lagi.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="transactions-list flex flex-col flex-1 h-full min-h-0 space-y-4">
      {/* Filters */}
      <div className="transaction-filters">
        <div className="transaction-filter">
          <label className="text-xs font-medium text-muted-foreground">Tanggal mulai</label>
          <DatePicker
            date={filterDate(searchParams.get("startDate"))}
            setDate={(d) => updateFilter("startDate", d ? format(d, "yyyy-MM-dd") : "")}
            className="w-full"
            placeholder="Pilih tanggal mulai" ariaLabel="Tanggal mulai"
          />
        </div>
        <div className="transaction-filter">
          <label className="text-xs font-medium text-muted-foreground">Tanggal akhir</label>
          <DatePicker
            date={filterDate(searchParams.get("endDate"))}
            setDate={(d) => updateFilter("endDate", d ? format(d, "yyyy-MM-dd") : "")}
            className="w-full"
            placeholder="Pilih tanggal akhir" ariaLabel="Tanggal akhir"
          />
        </div>
        <div className="transaction-filter">
          <label className="text-xs font-medium text-muted-foreground">Status</label>
          <Select
            value={selectedStatus}
            onValueChange={(val) => updateFilter("status", val)}
          >
            <SelectTrigger aria-label="Filter status transaksi">
              <SelectValue>{selectedStatus === "ALL" ? "Semua status" : statusLabels[selectedStatus] ?? "Status tidak dikenal"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua</SelectItem>
              <SelectItem value="COMPLETED">Selesai</SelectItem>
              <SelectItem value="PENDING">Menunggu pembayaran</SelectItem>
              <SelectItem value="CANCELLED">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {(searchParams.get("startDate") || searchParams.get("endDate") || searchParams.get("status")) && (
          <Button
            variant="ghost"
            onClick={() => router.push("/transactions")}
            className="text-muted-foreground hover:text-foreground mb-0.5"
          >
            Hapus filter
          </Button>
        )}
        <div className="transaction-tools">
          <div className="flex bg-muted/50 rounded-md p-1 items-center border hidden lg:flex">
            <Button variant="ghost" size="sm" className="h-8 text-xs px-3" onClick={() => setPreset(1)}>Hari Ini</Button>
            <Button variant="ghost" size="sm" className="h-8 text-xs px-3" onClick={() => setPreset(7)}>7 Hari</Button>
            <Button variant="ghost" size="sm" className="h-8 text-xs px-3" onClick={() => setPreset(30)}>30 Hari</Button>
          </div>
          <Button 
            variant="outline" 
            onClick={handleExport}
            disabled={isExporting}
          >
            {isExporting ? "Mengekspor..." : "Ekspor CSV"}
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">{totalCount} transaksi{hasFilters ? " sesuai filter" : ""}</p>
      <DataTable
        columns={columns}
        data={transactions}
        isLoading={false}
        emptyMessage={hasFilters ? "Tidak ada transaksi yang cocok. Ubah atau hapus filter." : "Belum ada transaksi."}
        pagination={{
          page: currentPage,
          pageSize: pageSize,
          total: totalCount,
          onPageChange: (page) => updateFilter("page", String(page))
        }}
        expandable={{
          expandedId,
          onExpand: (id) => setExpandedId(expandedId === id ? null : id),
          renderExpanded: (tx) => (
            <div className="p-3 sm:p-6 flex flex-col lg:flex-row gap-4 lg:gap-8">
              {/* Items List */}
              <div className="flex-1 space-y-3">
                <p className="md:hidden text-xs text-muted-foreground">Kasir: {tx.cashier.name} · {paymentLabel(tx.paymentMethod)}</p>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-3 tracking-wider">Rincian barang</h4>
                <div className="space-y-2">
                  {tx.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-sm">
                      <span>
                        <span className="font-medium">{item.quantity}x</span> {item.productName} <span className="text-muted-foreground text-xs ml-1">({formatIDR(item.unitPrice)})</span>
                      </span>
                      <span className="font-price text-muted-foreground">{formatIDR(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
                {tx.note && (
                  <div className="mt-5 pt-5 border-t border-border/50">
                    <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2 tracking-wider">Catatan</h4>
                    <p className="text-sm italic text-muted-foreground">{tx.note}</p>
                  </div>
                )}
              </div>
              {/* Financial Summary */}
              <div className="w-full lg:w-72 bg-background p-5 rounded-2xl border shadow-sm space-y-2 text-sm self-start">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-price">{formatIDR(tx.subtotal)}</span>
                </div>
                {tx.discountAmount > 0 && (
                  <div className="flex justify-between text-success">
                    <span>Diskon</span>
                    <span className="font-price">−{formatIDR(tx.discountAmount)}</span>
                  </div>
                )}
                {tx.taxAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Pajak</span>
                    <span className="font-price">{formatIDR(tx.taxAmount)}</span>
                  </div>
                )}
                {tx.shippingCost > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Ongkir</span>
                    <span className="font-price">{formatIDR(tx.shippingCost)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-3 mt-3 border-t border-border text-base">
                  <span>Total</span>
                  <span className="font-price text-primary">{formatIDR(tx.total)}</span>
                </div>
                
                <div className="mt-4 pt-4 border-t border-border space-y-2 text-xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Dibayar ({paymentLabel(tx.paymentMethod)})</span>
                    <span className="font-price">{formatIDR(tx.amountPaid)}</span>
                  </div>
                  {tx.changeDue > 0 && (
                    <div className="flex justify-between text-muted-foreground font-medium">
                      <span>Kembalian</span>
                      <span className="font-price">{formatIDR(tx.changeDue)}</span>
                    </div>
                  )}
                </div>
                <div className="mt-4 pt-4 border-t border-border">
                  <Button 
                    variant="secondary" 
                    className="w-full font-medium"
                    onClick={() => window.open(`/receipt/${tx.id}`, '_blank', 'noopener,noreferrer')}
                  >
                    Lihat struk
                  </Button>
                </div>
              </div>
              {/* Actions */}
              {((tx.paymentMethod === "CASH" && tx.status === "COMPLETED") ||
                (tx.paymentMethod === "QRIS" && tx.status === "PENDING")) && (
                <div className="w-40 self-start">
                  <Button
                    variant="destructive"
                    onClick={(e) => { e.stopPropagation(); openVoidDialog(tx.id); }}
                    disabled={isVoiding === tx.id}
                    className="w-full text-xs"
                  >
                    {isVoiding === tx.id
                      ? "Membatalkan…"
                      : tx.paymentMethod === "QRIS"
                        ? "Batalkan QRIS"
                        : "Batalkan transaksi"}
                  </Button>
                </div>
              )}
            </div>
          )
        }}
      />

      <Dialog open={voidDialogOpen} onOpenChange={setVoidDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan transaksi</DialogTitle>
            <DialogDescription>
              {voidTarget?.transactionNumber ?? "Transaksi yang dipilih"} akan dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
            {voidTarget?.paymentMethod === "QRIS" ? "Pembatalan mengikuti status QRIS. Jangan menerima pembayaran ulang sebelum status dipastikan." : "Stok barang dan poin pelanggan dikembalikan. Transaksi tetap tercatat sebagai dibatalkan."}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidDialogOpen(false)}>
              Kembali
            </Button>
            <Button variant="destructive" onClick={confirmVoid}>
              Batalkan transaksi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
