import { z } from "zod";
export const productFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sku: z.string().min(1, "SKU is required"),
  barcode: z.string().optional(),
  price: z.coerce.number().min(0, "Price must be ≥ 0"),
  costPrice: z.coerce.number().min(0).optional(),
  stock: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  categoryId: z.string().optional(),
  imageUrl: z.string().optional().or(z.literal("")),
});


export const productCreateSchema = z.object({
      name: z.string().min(1),
      sku: z.string().min(1),
      price: z.number().min(0),
      categoryId: z.string().optional().nullable(),
      imageUrl: z.string().url().optional().nullable(),
      initialStock: z.number().int().min(0).default(0),
      lowStockThreshold: z.number().int().min(0).default(10),
    });

export const productUpdateSchema = z.object({
      id: z.string(),
      name: z.string().min(1),
      sku: z.string().min(1),
      price: z.number().min(0),
      categoryId: z.string().optional().nullable(),
      imageUrl: z.string().url().optional().nullable(),
      lowStockThreshold: z.number().int().min(0).default(10),
    });

export const productIdSchema = z.object({ id: z.string() });

export const productAdjustSchema = z.object({
      id: z.string(),
      type: z.enum(["ADD", "SUBTRACT", "SET"]),
      quantity: z.number().int().min(0),
      reason: z.string().min(1),
    });
