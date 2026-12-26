import { Package, Plus } from "@phosphor-icons/react";
import { formatIDR } from "@/lib/utils";
import { isLowStock } from "../catalog";

interface BaseProduct {
  id: string;
  name: string;
  sku?: string;
  price: number;
  stock: number;
  imageUrl?: string | null;
  lowStockThreshold?: number | null;
}
interface ProductCardProps<T extends BaseProduct> {
  product: T;
  inCartQty?: number;
  lowStockThreshold?: number;
  onAddToCart: (product: T) => void;
  disabled?: boolean;
}
export function ProductCard<T extends BaseProduct>({ product, inCartQty = 0, lowStockThreshold = 0, onAddToCart, disabled = false }: ProductCardProps<T>) {
  const outOfStock = product.stock <= 0;
  const allStockInCart = !outOfStock && inCartQty >= product.stock;
  const unavailable = disabled || outOfStock || allStockInCart;
  const low = isLowStock(product, lowStockThreshold);
  const stockLabel = outOfStock ? "Habis" : allStockInCart ? "Di keranjang" : low ? `Stok ${product.stock}` : `${product.stock} tersedia`;
  return (
    <button type="button" className="pos-product" disabled={unavailable} onClick={() => onAddToCart(product)}
      aria-label={outOfStock ? `${product.name}: stok habis` : allStockInCart ? `${product.name}: seluruh stok ada di keranjang` : `Tambah ${product.name} ke keranjang`}>
      <span className="pos-product-art">
        {product.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={product.imageUrl} alt="" loading="lazy" />
        ) : <Package size={40} weight="duotone" aria-hidden="true" />}
        <span className="pos-stock-badge" data-low={low || outOfStock}>{stockLabel}</span>
      </span>
      <span className="pos-product-info">
        <span className="pos-product-name">{product.name}</span>
        <span className="pos-product-sku">{product.sku}<span className="pos-list-stock"> · {stockLabel}</span></span>
        <span className="pos-product-price"><strong>{formatIDR(product.price)}</strong><span className="pos-add" aria-hidden="true">{unavailable ? "–" : <Plus size={19} />}</span></span>
      </span>
      {inCartQty > 0 && <span className="pos-qty-badge">{inCartQty}</span>}
    </button>
  );
}
