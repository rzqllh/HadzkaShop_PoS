import { z } from "zod";
export const customerIdSchema = z.object({ id: z.string() });
export const customerCreateSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
});
export const customerUpdateSchema = customerCreateSchema.extend({ id: z.string() });
export type CustomerCreate = z.infer<typeof customerCreateSchema>;
export type CustomerUpdate = z.infer<typeof customerUpdateSchema>;
