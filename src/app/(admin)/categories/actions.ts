"use server";

import { z } from "zod";
import { prisma } from "@/server/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { categoryRepository, categoryService, categoryFormSchema } from "@/server/modules/categories";

const categories = () => categoryService(categoryRepository(prisma));

export type CategoryFormState = {
  errors?: Record<string, string[]>;
  message?: string;
  success?: boolean;
};

async function getOwnerShopId(): Promise<string | null> {
  const session = await auth();
  if (session?.user?.role !== "OWNER") return null;
  return session.user.shopId;
}

export async function createCategory(
  prevState: CategoryFormState,
  formData: FormData
): Promise<CategoryFormState> {
  const shopId = await getOwnerShopId();
  if (!shopId) return { message: "Unauthorized", success: false };

  const result = categoryFormSchema.safeParse({
    name: formData.get("name"),
    sortOrder: formData.get("sortOrder") || 0,
  });
  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors, success: false };
  }

  await categories().create(shopId, result.data);

  revalidatePath("/categories");
  return { message: "Category created.", success: true };
}

export async function updateCategory(
  id: string,
  prevState: CategoryFormState,
  formData: FormData
): Promise<CategoryFormState> {
  if (!z.string().min(1).safeParse(id).success) return { success: false, message: "Invalid category ID." };
  const shopId = await getOwnerShopId();
  if (!shopId) return { message: "Unauthorized", success: false };

  const result = categoryFormSchema.safeParse({
    name: formData.get("name"),
    sortOrder: formData.get("sortOrder") || 0,
  });
  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors, success: false };
  }

  await categories().update(shopId, id, result.data);

  revalidatePath("/categories");
  return { message: "Category updated.", success: true };
}

export async function deleteCategory(id: string): Promise<{ success: boolean; message: string }> {
  if (!z.string().min(1).safeParse(id).success) return { success: false, message: "Invalid category ID." };
  const shopId = await getOwnerShopId();
  if (!shopId) return { success: false, message: "Unauthorized" };

  const result = await categories().removeIfUnused(shopId, id);
  if (result.success) revalidatePath("/categories");
  return result;
}
