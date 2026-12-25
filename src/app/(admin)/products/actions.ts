"use server";

import { z } from "zod";
import { productsService, type ProductFormState } from "@/server/modules/products/products.service";
import { prisma } from "@/server/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { productFormSchema } from "@/server/modules/products/products.schema";
import { productsRepository } from "@/server/modules/products/products.repository";

async function getOwnerActor(): Promise<{ shopId: string; userId: string } | null> {
  const session = await auth();
  if (session?.user?.role !== "OWNER") return null;
  return { shopId: session.user.shopId, userId: session.user.id };
}



export async function createProduct(
  prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  const actor = await getOwnerActor();
  if (!actor) return { message: "Unauthorized", success: false };
  const raw = {
    name: formData.get("name"),
    sku: formData.get("sku"),
    barcode: formData.get("barcode") || undefined,
    price: formData.get("price"),
    costPrice: formData.get("costPrice") || undefined,
    stock: formData.get("stock") || 0,
    lowStockThreshold: formData.get("lowStockThreshold") || undefined,
    categoryId: formData.get("categoryId") || undefined,
    imageUrl: formData.get("imageUrl") || undefined,
  };

  const result = productFormSchema.safeParse(raw);
  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors, success: false };
  }

  const saved = await productsService(productsRepository(prisma)).saveForm(actor, result.data);
  if (saved.success) revalidatePath("/products");
  return saved;
}

export async function updateProduct(
  id: string,
  prevState: ProductFormState,
  formData: FormData
): Promise<ProductFormState> {
  if (!z.string().min(1).safeParse(id).success) return { success: false, message: "Invalid product ID." };
  const actor = await getOwnerActor();
  if (!actor) return { message: "Unauthorized", success: false };
  const raw = {
    name: formData.get("name"),
    sku: formData.get("sku"),
    barcode: formData.get("barcode") || undefined,
    price: formData.get("price"),
    costPrice: formData.get("costPrice") || undefined,
    stock: formData.get("stock") || 0,
    lowStockThreshold: formData.get("lowStockThreshold") || undefined,
    categoryId: formData.get("categoryId") || undefined,
    imageUrl: formData.get("imageUrl") || undefined,
  };

  const result = productFormSchema.safeParse(raw);
  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors, success: false };
  }

  const saved = await productsService(productsRepository(prisma)).saveForm(actor, result.data, id);
  if (saved.success) revalidatePath("/products");
  return saved;
}

export async function archiveProduct(id: string): Promise<{ success: boolean; message: string }> {
  if (!z.string().min(1).safeParse(id).success) return { success: false, message: "Invalid product ID." };
  const actor = await getOwnerActor();
  if (!actor) return { success: false, message: "Unauthorized" };
  const { shopId } = actor;

  await productsRepository(prisma).update(shopId, id, { isActive: false });

  revalidatePath("/products");
  return { success: true, message: "Product archived." };
}

export async function restoreProduct(id: string): Promise<{ success: boolean; message: string }> {
  if (!z.string().min(1).safeParse(id).success) return { success: false, message: "Invalid product ID." };
  const actor = await getOwnerActor();
  if (!actor) return { success: false, message: "Unauthorized" };
  const { shopId } = actor;

  await productsRepository(prisma).update(shopId, id, { isActive: true });

  revalidatePath("/products");
  return { success: true, message: "Product restored." };
}
