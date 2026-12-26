"use client";

import Link from "next/link";
import { api } from "@/trpc/react";

export function StockNotice() {
  const { data, isError } = api.products.getLowStockCount.useQuery();
  if (isError) return <Link href="/products">Status stok belum tersedia. Lihat produk.</Link>;
  if (data == null) return <span role="status">Memuat stok…</span>;
  return data > 0
    ? <Link href="/products" className="stock-alert">{data} produk stoknya menipis atau habis</Link>
    : <Link href="/products">Tidak ada stok menipis</Link>;
}
