import { stockMovementsSchema } from "@/server/modules/inventory/stock-movements.schema";
import { getStockMovements } from "@/server/modules/inventory/stock-movements.repository";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";



export const stockMovementsRouter = createTRPCRouter({
  getAll: protectedProcedure
    .input(
      stockMovementsSchema
    )
    .query(async ({ ctx, input }) => {
      if (ctx.session.user.role !== "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only owners can view stock movements." });
      }

      return getStockMovements(ctx.db, ctx.session.user.shopId, input);
    }),
});
