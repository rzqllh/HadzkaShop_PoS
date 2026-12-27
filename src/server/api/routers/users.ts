import { listUsers } from "@/server/modules/users/users.repository";
import { userCreateSchema, userUpdateProfileSchema, userUpdateEmailSchema, userUpdatePasswordSchema, userIdSchema } from "@/server/modules/users/users.schema";
import { TRPCError } from "@trpc/server";

import { createTRPCRouter, ownerProcedure } from "@/server/api/trpc";
import { createAuthAdminGateway } from "@/lib/neon-auth-admin";
import {
  createStaffWithDatabase,
  deactivateUserWithDatabase,
  updateUserEmailWithDatabase,
  updateUserPassword,
  updateUserProfileWithDatabase,
} from "@/server/modules/users/service";

function userMutationError(error: unknown): never {
  throw new TRPCError({
    code:
      error instanceof Error && error.message.includes("digunakan")
        ? "CONFLICT"
        : "BAD_REQUEST",
    message: error instanceof Error ? error.message : "Operasi pengguna gagal",
  });
}

export const usersRouter = createTRPCRouter({
  getAll: ownerProcedure.query(async ({ ctx }) => {
    return listUsers(ctx.db, ctx.session.user.shopId);
  }),

  create: ownerProcedure
    .input(
      userCreateSchema,
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createStaffWithDatabase(
          ctx.db,
          createAuthAdminGateway(),
          {
            actorId: ctx.session.user.id,
            shopId: ctx.session.user.shopId,
            input,
          },
        );
      } catch (error) {
        userMutationError(error);
      }
    }),

  updateProfile: ownerProcedure
    .input(
      userUpdateProfileSchema,
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await updateUserProfileWithDatabase(ctx.db, {
          actorId: ctx.session.user.id,
          shopId: ctx.session.user.shopId,
          userId: input.id,
          name: input.name,
          role: input.role,
        }, createAuthAdminGateway());
      } catch (error) {
        userMutationError(error);
      }
    }),

  updateEmail: ownerProcedure
    .input(userUpdateEmailSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await updateUserEmailWithDatabase(
          ctx.db,
          createAuthAdminGateway(),
          {
            actorId: ctx.session.user.id,
            shopId: ctx.session.user.shopId,
            userId: input.id,
            email: input.email,
          },
        );
      } catch (error) {
        userMutationError(error);
      }
    }),

  updatePassword: ownerProcedure
    .input(
      userUpdatePasswordSchema,
    )
    .mutation(async ({ ctx, input }) => {
      try {
        await updateUserPassword(ctx.db, createAuthAdminGateway(), {
          actorId: ctx.session.user.id,
          shopId: ctx.session.user.shopId,
          userId: input.id,
          password: input.password,
        });
        return { success: true };
      } catch (error) {
        userMutationError(error);
      }
    }),

  deactivate: ownerProcedure
    .input(userIdSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await deactivateUserWithDatabase(
          ctx.db,
          createAuthAdminGateway(),
          {
            actorId: ctx.session.user.id,
            shopId: ctx.session.user.shopId,
            userId: input.id,
          },
        );
        return { success: true };
      } catch (error) {
        userMutationError(error);
      }
    }),
});
