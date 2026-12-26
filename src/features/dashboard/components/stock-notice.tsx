"use client";

import Link from "next/link";
import { api } from "@/trpc/react";

export function StockNotice() {
  const { data, isError } = api.products.getLowStockCount.useQuery();
  if (isError) return <Link href="/products">Cek stok di Produk</Link>;
  if (data == null) return <span role="status">Memuat stok…</span>;
  return data > 0
    ? <Link href="/products" className="stock-alert">{data} stok menipis</Link>
    : <Link href="/products">Lihat produk</Link>;
}
