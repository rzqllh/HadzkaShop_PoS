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
    async removeIfUnused(shopId: string, id: string) {
      const result = await repository.removeUnused(shopId, id);
      if (result.kind === "notFound") return { success: false as const, code: "NOT_FOUND" as const, message: "Kategori tidak ditemukan." };
      if (result.kind === "integrityConflict") return { success: false as const, code: "CONFLICT" as const, message: "Kategori memiliki keterkaitan data yang tidak valid. Hubungi pengelola." };
      if (result.kind === "inUse") return { success: false as const, code: "CONFLICT" as const, message: `Kategori masih digunakan oleh ${result.count} produk aktif. Pindahkan produk terlebih dahulu.` };
      return { success: true as const, message: "Kategori berhasil dihapus.", category: result.category };
    },
  };
}
