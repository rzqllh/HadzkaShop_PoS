import { shopSettingsSchema } from "@/server/modules/shop/shop.schema";
import { shopRepository } from "@/server/modules/shop/shop.repository";
import { createTRPCRouter, ownerProcedure } from "@/server/api/trpc";

export const shopRouter = createTRPCRouter({
  getSettings: ownerProcedure.query(async ({ ctx }) => {
    const shop = await shopRepository(ctx.db).find(ctx.session.user.shopId);
    if (!shop) return null;
    return {
      ...shop,
      taxRate: Number(shop.taxRate),
    };
  }),

  updateSettings: ownerProcedure
    .input(
      shopSettingsSchema
    )
    .mutation(async ({ ctx, input }) => {
      return shopRepository(ctx.db).update(ctx.session.user.shopId, input);
    }),
});
