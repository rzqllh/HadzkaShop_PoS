import { getBusinessDate } from "@/server/modules/checkout/money";
import { readShopTimeZone } from "@/server/modules/shop/shop.repository";
import type { PrismaClient } from "@/generated/prisma/client";
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { readGoogleApiKey } from '@/server/config/env';
import { streamText, tool, type ModelMessage } from 'ai';
import { z } from 'zod';
import { adjustInventory } from '@/server/modules/inventory/service';
import { lookupCopilotProduct, loadCopilotSales } from './copilot.repository';
export function streamCopilot(db: PrismaClient, actor: { shopId: string; userId: string; role: string }, coreMessages: ModelMessage[]) {
  const { shopId, userId, role } = actor;
  return streamText({
    model: createGoogleGenerativeAI({ apiKey: readGoogleApiKey() })('gemini-3.6-flash'),
    system: "Anda adalah AI Copilot cerdas untuk aplikasi Point of Sale (POS) Hadzka's Shop. Tugas Anda adalah membantu pemilik toko dan staf dalam mengelola kasir, mengecek inventaris, menambah stok, serta melihat data penjualan harian. Jawablah dalam bahasa Indonesia yang ramah, profesional, dan ringkas. Jika ada anggota keluarga yang tidak mengerti fitur tertentu, Anda bisa menjelaskannya dengan mudah. Selalu gunakan alat (tools) yang tersedia jika diminta informasi atau tindakan yang spesifik. Misalnya, gunakan `addStock` untuk menambah stok, `getInventory` untuk mengecek stok, dan `getSalesToday` untuk melihat penjualan. PENTING: Jika alat mengembalikan pesan error seperti 'Product not found', JANGAN memanggil alat yang sama berulang kali. Langsung beritahu pengguna bahwa produk tidak ditemukan atau belum terdaftar di sistem.",
    messages: coreMessages,
    tools: {
      getInventory: tool({
        description: 'Get the current stock of a product by SKU or Name',
        inputSchema: z.object({
          productNameOrSku: z.string().trim().min(1).max(120),
        }),
        execute: async (args: { productNameOrSku: string }) => {
          const lookup = await lookupCopilotProduct(db, shopId, args.productNameOrSku);
          if (lookup.kind === "notFound") return 'Product not found';
          if (lookup.kind === "ambiguous") return { error: "Beberapa produk cocok. Tentukan SKU yang tepat.", matches: lookup.matches };
          const product = lookup.product;
          return { availableStock: product.stock - product.reservedStock, ...(role === "OWNER" ? { stock: product.stock, reservedStock: product.reservedStock } : {}), name: product.name, sku: product.sku, price: Number(product.price) };
        },
      }),
      addStock: tool({
        description: 'Add physical stock to a product when new items arrive from a supplier.',
        inputSchema: z.object({
          productNameOrSku: z.string().trim().min(1).max(120),
          quantity: z.number().int().positive().max(2_147_483_647),
          reason: z.string().trim().max(1000).optional(),
        }),
        execute: async (args: { productNameOrSku: string; quantity: number; reason?: string }) => {
          if (role !== 'OWNER') {
            return 'Permission denied: Only OWNER can add stock.';
          }

          const lookup = await lookupCopilotProduct(db, shopId, args.productNameOrSku);
          if (lookup.kind === "notFound") return 'Product not found';
          if (lookup.kind === "ambiguous") return { error: "Beberapa produk cocok. Tentukan SKU yang tepat.", matches: lookup.matches };
          const product = lookup.product;

          try {
            const updated = await adjustInventory(db, {
              shopId,
              productId: product.id,
              userId,
              mode: "ADD",
              quantity: args.quantity,
              reason: args.reason || "AI Copilot added stock",
              requireActive: true,
            });
            return `Added ${args.quantity} to ${product.name}. New stock is ${updated.stock}.`;
          } catch {
            return 'Failed to add stock';
          }
        }
      }),
      getSalesToday: tool({
        description: 'Get aggregated sales data for today',
        inputSchema: z.object({}),
        execute: async () => {
          if (role !== "OWNER") return "Permission denied: Hanya pemilik yang dapat melihat ringkasan penjualan.";
          const { timeZone } = await readShopTimeZone(db, shopId);
          const today = getBusinessDate(new Date(), timeZone);

          const transactions = await loadCopilotSales(db, shopId, today);

          const totalRevenue = transactions.reduce((sum, tx) => sum + Number(tx.total), 0);
          const totalTransactions = transactions.length;

          return { totalRevenue, totalTransactions, date: today.toISOString() };
        }
      })
    }
  });

}
