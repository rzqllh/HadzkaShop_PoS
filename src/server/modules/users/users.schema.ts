import { z } from "zod";

export const userCreateSchema = z.object({
        name: z.string().trim().min(1),
        email: z.string().email(),
        password: z.string().min(8, "Password minimal 8 karakter"),
        role: z.literal("CASHIER").default("CASHIER"),
      });

export const userUpdateProfileSchema = z.object({
        id: z.string().uuid(),
        name: z.string().trim().min(1),
        role: z.literal("CASHIER"),
      });

export const userUpdateEmailSchema = z.object({ id: z.string().uuid(), email: z.string().email() });

export const userUpdatePasswordSchema = z.object({
        id: z.string().uuid(),
        password: z.string().min(8, "Password minimal 8 karakter"),
      });

export const userIdSchema = z.object({ id: z.string().uuid() });
