import { productsService, ProductPolicyError } from "@/server/modules/products/products.service";
import { productCreateSchema, productUpdateSchema, productIdSchema, productAdjustSchema } from "@/server/modules/products/products.schema";
import { productsRepository } from "@/server/modules/products/products.repository";
import { createTRPCRouter, ownerProcedure, protectedProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";
import {
  adjustInventory,
} from "@/server/modules/inventory/service";

async function productMutation<T>(operation: () => Promise<T>) {
  try { return await operation(); }
  catch (error) {
    if (error instanceof ProductPolicyError) throw new TRPCError({ code: error.code, message: error.message });
    throw error;
  }
}

export const productsRouter = createTRPCRouter({
  getAll: protectedProcedure.query(async ({ ctx }) => {
    return productsRepository(ctx.db).list(ctx.session.user.shopId);
  }),

  create: ownerProcedure
    .input(productCreateSchema)
    .mutation(({ ctx, input }) => productMutation(() =>
      productsService(productsRepository(ctx.db)).create({ shopId: ctx.session.user.shopId, userId: ctx.session.user.id }, input))),

  update: ownerProcedure
    .input(productUpdateSchema)
    .mutation(({ ctx, input }) => productMutation(() =>
      productsService(productsRepository(ctx.db)).update(ctx.session.user.shopId, input))),

  // Soft delete
  delete: ownerProcedure
    .input(productIdSchema)
    .mutation(async ({ ctx, input }) => {
      return productsRepository(ctx.db).update(ctx.session.user.shopId, input.id, { isActive: false });
    }),

  getLowStockCount: protectedProcedure.query(async ({ ctx }) => {
    return productsService(productsRepository(ctx.db)).lowStockCount(ctx.session.user.shopId);
  }),

  adjustStock: ownerProcedure
    .input(productAdjustSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await adjustInventory(ctx.db, {
          shopId: ctx.session.user.shopId,
          productId: input.id,
          userId: ctx.session.user.id,
          mode: input.type,
          quantity: input.quantity,
          reason: input.reason,
        });
      } catch (error) {
        throw new TRPCError({
          code: error instanceof Error && error.message.includes("ditemukan")
            ? "NOT_FOUND"
            : "BAD_REQUEST",
          message: error instanceof Error ? error.message : "Gagal mengubah stok",
        });
      }
    }),
});
