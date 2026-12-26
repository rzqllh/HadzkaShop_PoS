import type { ReactNode } from "react";
import { formatIDR } from "@/lib/utils";

type StatCardProps = {
  title: string;
  amount: number | null;
  currency?: boolean;
  icon: ReactNode;
  children?: ReactNode;
};

export function StatCard({ title, amount, currency, icon, children }: StatCardProps) {
  const value = amount === null || !Number.isFinite(amount)
    ? null
    : currency ? formatIDR(amount) : amount.toLocaleString("id-ID");
  return (
    <div className="metric">
      <dt>
        {title}
        <span aria-hidden="true" className="metric-icon">{icon}</span>
      </dt>
      <dd>
        {value === null ? (
          <span className="text-sm text-muted-foreground">Belum tersedia</span>
        ) : (
          <span className="metric-value" data-length={value.length > 14 ? "long" : undefined}>
            {currency && <span className="metric-unit">{amount! < 0 ? "−Rp" : "Rp"}</span>}
            {currency ? value.replace(/^-?Rp\s*/, "") : value}
          </span>
        )}
        {children}
      </dd>
    </div>
  );
}
