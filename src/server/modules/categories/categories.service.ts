import type { CategoryRepository } from "./categories.repository";
import type { CategoryInput, CategoryUpdate } from "./categories.schema";

export function categoryService(repository: CategoryRepository) {
  return {
    list: (shopId: string) => repository.list(shopId),
    async createNext(shopId: string, input: CategoryInput) {
      const highest = await repository.highest(shopId);
      return repository.create(shopId, { name: input.name, sortOrder: highest ? highest.sortOrder + 1 : 0 });
    },
    create: (shopId: string, data: { name: string; sortOrder: number }) =>
      repository.create(shopId, data),
    updateName: (shopId: string, input: CategoryUpdate) =>
      repository.update(shopId, input.id, { name: input.name }),
    update: (shopId: string, id: string, data: { name: string; sortOrder: number }) =>
      repository.update(shopId, id, data),
    remove: (shopId: string, id: string) => repository.remove(shopId, id),
    async removeIfUnused(shopId: string, id: string) {
      const count = await repository.countActiveProducts(id);
      if (count > 0) return { success: false as const, message: `Cannot delete — ${count} active product(s) use this category. Reassign them first.` };
      await repository.remove(shopId, id);
      return { success: true as const, message: "Category deleted." };
    },
  };
}
