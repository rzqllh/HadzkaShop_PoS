import { z } from "zod";
import { StockMovementType } from "@/generated/prisma/client";
export const stockMovementsSchema = z.object({
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(100).default(25),
        type: z.nativeEnum(StockMovementType).optional(),
        productId: z.string().optional(),
      });
export type StockMovementsInput = z.infer<typeof stockMovementsSchema>;
