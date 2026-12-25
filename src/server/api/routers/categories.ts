import { TRPCError } from "@trpc/server";
import { createTRPCRouter, ownerProcedure, protectedProcedure } from "@/server/api/trpc";
import { categoryRepository, categoryService, categoryNameSchema, categoryUpdateSchema, categoryIdSchema } from "@/server/modules/categories";

export const categoriesRouter = createTRPCRouter({
  getAll: protectedProcedure.query(({ ctx }) =>
    categoryService(categoryRepository(ctx.db)).list(ctx.session.user.shopId)),
  create: ownerProcedure.input(categoryNameSchema).mutation(({ ctx, input }) =>
    categoryService(categoryRepository(ctx.db)).createNext(ctx.session.user.shopId, input)),
  update: ownerProcedure.input(categoryUpdateSchema).mutation(({ ctx, input }) =>
    categoryService(categoryRepository(ctx.db)).updateName(ctx.session.user.shopId, input)),
  delete: ownerProcedure.input(categoryIdSchema).mutation(async ({ ctx, input }) => {
    const result = await categoryService(categoryRepository(ctx.db)).removeIfUnused(ctx.session.user.shopId, input.id);
    if (!result.success) throw new TRPCError({ code: result.code, message: result.message });
    return result.category;
  }),
});
