"use client";

import { LoadError } from "@/components/ui/load-error";

export default function PosError({ reset }: { reset: () => void }) {
  return (
    <section className="mx-auto max-w-xl p-4">
      <LoadError subject="Kasir" retry={reset} />
      <p className="mt-4 text-sm">Jika tadi sudah menekan tombol bayar, periksa status transaksi sebelum menerima pembayaran lagi.</p>
    </section>
  );
}
