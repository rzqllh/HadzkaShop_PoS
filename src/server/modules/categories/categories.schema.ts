import { z } from "zod";
export const categoryNameSchema = z.object({ name: z.string().min(1) });
export const categoryUpdateSchema = categoryNameSchema.extend({ id: z.string() });
export const categoryIdSchema = z.object({ id: z.string() });
export const categoryFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sortOrder: z.coerce.number().int().default(0),
});
export type CategoryInput = z.infer<typeof categoryNameSchema>;
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
