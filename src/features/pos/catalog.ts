type Stock = { stock: number; lowStockThreshold?: number | null };
type Product = Stock & { name: string; sku: string; category: { id: string } | null };

export function isLowStock(product: Stock, threshold: number) {
  return product.stock <= (product.lowStockThreshold ?? threshold);
}

export function matchesProduct(product: Product, filters: {
  category: string; lowOnly: boolean; threshold: number; query: string;
}) {
  if (filters.category !== "all" && filters.category !== product.category?.id) return false;
  if (filters.lowOnly && !isLowStock(product, filters.threshold)) return false;
  const query = filters.query.trim().toLowerCase();
  return !query || product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query);
}
