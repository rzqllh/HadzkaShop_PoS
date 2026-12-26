"use client";

import Link from "next/link";
import { api } from "@/trpc/react";

export function StockNotice({ linked = true }: { linked?: boolean }) {
  const { data, isError } = api.products.getLowStockCount.useQuery();
  if (isError) return linked ? <Link href="/products">Status stok belum tersedia. Lihat produk.</Link> : <span>Status stok belum tersedia.</span>;
  if (data == null) return <span role="status">Memuat stok…</span>;
  if (!linked) return <span className={data > 0 ? "stock-warning-copy" : undefined}>{data > 0 ? `${data} produk stoknya menipis atau habis` : "Tidak ada stok menipis"}</span>;
  return data > 0
    ? <Link href="/products" className="stock-alert">{data} produk stoknya menipis atau habis</Link>
    : <Link href="/products">Tidak ada stok menipis</Link>;
}
