import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { customersRepository } from "@/server/modules/customers/customers.repository";
import { customersService } from "@/server/modules/customers/customers.service";
import { customerIdSchema, customerCreateSchema, customerUpdateSchema } from "@/server/modules/customers/customers.schema";

function notFound(): never {
  throw new TRPCError({ code: "NOT_FOUND", message: "Pelanggan tidak ditemukan" });
}
export const customersRouter = createTRPCRouter({
  getAll: protectedProcedure.query(({ ctx }) => customersRepository(ctx.db).list(ctx.session.user.shopId)),
  getById: protectedProcedure.input(customerIdSchema).query(({ ctx, input }) =>
    customersRepository(ctx.db).detail(ctx.session.user.shopId, input.id)),
  create: protectedProcedure.input(customerCreateSchema).mutation(({ ctx, input }) =>
    customersRepository(ctx.db).create(ctx.session.user.shopId, input)),
  update: protectedProcedure.input(customerUpdateSchema).mutation(async ({ ctx, input }) => {
    const customer = await customersService(customersRepository(ctx.db)).update(ctx.session.user.shopId, input);
    return customer ?? notFound();
  }),
  delete: protectedProcedure.input(customerIdSchema).mutation(async ({ ctx, input }) => {
    if (!await customersService(customersRepository(ctx.db)).remove(ctx.session.user.shopId, input.id)) notFound();
    return { success: true };
  }),
});
