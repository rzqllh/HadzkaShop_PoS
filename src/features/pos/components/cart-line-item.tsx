import { Button } from "@/components/ui/button";
import { formatIDR } from "@/lib/utils";
import { Plus, Minus, Package } from "@phosphor-icons/react";

interface BaseProduct {
  id: string;
  name: string;
  price: number;
  stock: number;
  imageUrl?: string | null;
}

interface CartItem<T extends BaseProduct> {
  product: T;
  qty: number;
}

interface CartLineItemProps<T extends BaseProduct> {
  item: CartItem<T>;
  onUpdateQty: (productId: string, newQty: number) => void;
  disabled?: boolean;
}

export function CartLineItem<T extends BaseProduct>({ item, onUpdateQty, disabled = false }: CartLineItemProps<T>) {
  return (
    <div className="cart-line">
      {item.product.imageUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={item.product.imageUrl}
          alt={item.product.name}
          className="cart-line-image rounded-md object-cover flex-shrink-0 border border-border bg-muted"
        />
      ) : (
        <div className="cart-line-image rounded-md bg-muted flex items-center justify-center flex-shrink-0 border border-border">
          <Package size={24} weight="duotone" className="text-muted-foreground" aria-hidden="true" />
        </div>
      )}
      <div className="cart-line-name min-w-0">
        <h4 className="font-semibold text-sm leading-tight text-foreground line-clamp-2">
          {item.product.name}
        </h4>
        <p className="text-sm text-primary font-price mt-1">
          {formatIDR(item.product.price)}
        </p>
      </div>
      {/* Qty stepper */}
      <div className="cart-line-stepper flex items-center flex-shrink-0 bg-muted/50 rounded-lg p-0.5 border border-border">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onUpdateQty(item.product.id, item.qty - 1)}
          disabled={disabled}
          className="h-11 w-11 text-base rounded-md hover:bg-background"
          aria-label={`Kurangi jumlah ${item.product.name}`}
        >
          <Minus size={16} weight="bold" />
        </Button>
        <span className="w-6 text-center text-base font-price font-bold text-foreground">
          {item.qty}
        </span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onUpdateQty(item.product.id, item.qty + 1)}
          disabled={disabled || item.qty >= item.product.stock}
          className="h-11 w-11 text-base rounded-md hover:bg-background disabled:opacity-30"
          aria-label={`Tambah jumlah ${item.product.name}`}
        >
          <Plus size={16} weight="bold" />
        </Button>
      </div>
      <div className="cart-line-total text-right min-w-0">
        <span className="text-base font-price font-bold text-foreground">
          {formatIDR(Math.round(item.product.price) * item.qty)}
        </span>
      </div>
    </div>
  );
}
