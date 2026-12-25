import { getBusinessDate } from "@/server/modules/checkout/money";
import { readShopTimeZone } from "@/server/modules/shop/shop.repository";
import type { PrismaClient } from "@/generated/prisma/client";
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { readGoogleApiKey } from '@/server/config/env';
import { generateObject } from 'ai';
import { z } from 'zod';
import { loadCopilotContext } from './copilot.repository';
export async function getCopilotSuggestions(db: PrismaClient, shopId: string, role: string) {
  const { timeZone } = await readShopTimeZone(db, shopId);
  const today = getBusinessDate(new Date(), timeZone);
  const owner = role === "OWNER";
  const { productCount, salesCount, lowStockCount } = await loadCopilotContext(db, shopId, today, owner);
  const { object } = await generateObject({
    model: createGoogleGenerativeAI({ apiKey: readGoogleApiKey() })('gemini-3.6-flash'),
    schema: z.object({
      suggestions: z.array(
        z.object({
          label: z.string().describe("Short label for the button, e.g. 'Cek produk habis'"),
          prompt: z.string().describe("The actual prompt sent to the AI when clicked"),
          emoji: z.string().describe("A single relevant emoji")
        })
      ).length(2)
    }),
    system: "Anda adalah asisten POS Hadzka's Shop. Berdasarkan konteks data toko saat ini, berikan 2 saran pertanyaan/perintah yang paling berguna bagi pemilik toko. Gunakan bahasa Indonesia yang singkat dan natural.",
    prompt: `Konteks Toko Saat Ini:
- Jumlah Produk Aktif: ${productCount}
${owner ? `- Transaksi selesai hari ini: ${salesCount}\n` : ""}- Produk Stok Menipis (<5): ${lowStockCount}

${owner ? "Jika produk aktif 0, sarankan untuk menambahkan produk." : "Untuk kasir, sarankan hanya tugas pengecekan produk dan stok; jangan menyarankan tindakan pemilik atau akses laporan penjualan."} Jika ada stok menipis, sarankan untuk mengecek stok menipis. Berikan 2 saran yang variatif.`
  });

  return object;
}
