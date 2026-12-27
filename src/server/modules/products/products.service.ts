import type { z } from "zod";
import type { ProductsRepository } from "./products.repository";
import type { productCreateSchema, productUpdateSchema, productFormSchema } from "./products.schema";
import { optionalNeonStorageEndpoint } from "@/server/config/env";
import { isProductImageUrlForShop } from "@/server/modules/storage/product-images";
export function validateProductImageUrl(value: string | null | undefined, shopId: string) {
  if (!value) return null;
  const neonStorageEndpoint = optionalNeonStorageEndpoint();
  if (!neonStorageEndpoint || !isProductImageUrlForShop(value, { neonStorageEndpoint, shopId })) {
    throw new Error("URL gambar produk tidak valid untuk toko ini");
  }
  return value;
}

export class ProductPolicyError extends Error {
  constructor(public readonly code: "BAD_REQUEST" | "CONFLICT", message: string) { super(message); }
}
type ProductActor = { shopId: string; userId: string };
type ProductForm = z.infer<typeof productFormSchema>;
export type ProductFormState = { errors?: Record<string, string[]>; message?: string; success?: boolean };

function requireImage(value: string | null | undefined, shopId: string) {
  try { return validateProductImageUrl(value, shopId); }
  catch (error) { throw new ProductPolicyError("BAD_REQUEST", error instanceof Error ? error.message : "URL gambar tidak valid"); }
}
export function productsService(repository: ProductsRepository) {
  async function checkCategory(shopId: string, categoryId?: string | null) {
    if (categoryId && !await repository.category(shopId, categoryId)) {
      throw new ProductPolicyError("BAD_REQUEST", "Kategori tidak ditemukan untuk toko ini");
    }
  }
  return {
    async create(actor: ProductActor, input: z.infer<typeof productCreateSchema>) {
      await checkCategory(actor.shopId, input.categoryId);
      if (await repository.bySku(actor.shopId, input.sku)) throw new ProductPolicyError("CONFLICT", "SKU sudah digunakan");
      return repository.createWithStock(actor.shopId, {
        name: input.name, sku: input.sku, price: input.price, categoryId: input.categoryId,
        imageUrl: requireImage(input.imageUrl, actor.shopId), lowStockThreshold: input.lowStockThreshold,
      }, input.initialStock > 0 ? { userId: actor.userId, mode: "ADD", quantity: input.initialStock, reason: "Stok awal" } : null);
    },
    async update(shopId: string, input: z.infer<typeof productUpdateSchema>) {
      await checkCategory(shopId, input.categoryId);
      const existing = await repository.bySku(shopId, input.sku);
      if (existing && existing.id !== input.id) throw new ProductPolicyError("CONFLICT", "SKU sudah digunakan");
      return repository.update(shopId, input.id, {
        name: input.name, sku: input.sku, price: input.price, categoryId: input.categoryId,
        imageUrl: requireImage(input.imageUrl, shopId), lowStockThreshold: input.lowStockThreshold,
      });
    },
    async lowStockCount(shopId: string) {
      const products = await repository.lowStockRows(shopId);
      return products.filter(p => p.stock <= (p.lowStockThreshold || 0)).length;
    },
    async saveForm(actor: ProductActor, data: ProductForm, id?: string): Promise<ProductFormState> {
      const { shopId, userId } = actor;
      const existing = id ? await repository.otherSku(shopId, data.sku, id) : await repository.bySku(shopId, data.sku);
      if (existing) return { errors: { sku: [id ? "SKU already used by another product." : "SKU already exists in this shop."] }, success: false };
      if (data.categoryId && !await repository.category(shopId, data.categoryId)) {
        return { errors: { categoryId: ["Category not found in this shop."] }, success: false };
      }
      const { stock, ...fields } = data;
      const productData = { ...fields, categoryId: data.categoryId || null,
        imageUrl: validateProductImageUrl(data.imageUrl, shopId), costPrice: data.costPrice ?? null,
        lowStockThreshold: data.lowStockThreshold ?? null, barcode: data.barcode || null };
      if (id) await repository.updateWithStock(shopId, id, productData, { userId, mode: "SET", quantity: stock, reason: "Stok diubah dari form produk" });
      else await repository.createWithStock(shopId, productData, { userId, mode: "ADD", quantity: stock, reason: "Stok awal" });
      return { success: true, message: id ? "Product updated." : "Product created." };
    },
  };
}
