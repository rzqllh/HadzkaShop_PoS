import { z } from "zod";
export const shopSettingsSchema = z.object({
        name: z.string().min(1, "Nama toko wajib diisi"),
        address: z.string().optional(),
        phone: z.string().optional(),
        taxRate: z.number().min(0).max(100),
        lowStockThreshold: z.number().min(0),
        receiptHeader: z.string().optional(),
        receiptFooter: z.string().optional(),
      });
export type ShopSettings = z.infer<typeof shopSettingsSchema>;
