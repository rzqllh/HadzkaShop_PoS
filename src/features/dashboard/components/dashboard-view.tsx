import Link from "next/link";
import { ArrowUpRight, CalendarBlank, ChartLineUp, Money, Package, Receipt } from "@phosphor-icons/react/dist/ssr";
import { formatIDR } from "@/lib/utils";
import { RevenueChart, type RevenueDay } from "./revenue-chart";
import { StatCard } from "./stat-card";
import { StockNotice } from "./stock-notice";

type Props = {
  name: string | null;
  today: Date;
  timeZone: string;
  revenue: number | null;
  todayTxCount: number | null;
  todayProfit: number | null;
  productCount: number | null;
  last7Days: RevenueDay[];
  topSellingProducts: { name: string; quantity: number; revenue: number }[];
  recentTxs: { id: string; transactionNumber: string; createdAt: Date; cashier: string; total: number }[];
};

export function DashboardView({
  name, today, timeZone, revenue, todayTxCount, todayProfit, productCount,
  last7Days, topSellingProducts, recentTxs,
}: Props) {
  const firstName = name?.trim().split(/\s+/)[0];
  const businessDay = today.toLocaleDateString("id-ID", { dateStyle: "full", timeZone: "UTC" });
  const txTime = new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone,
  });

  return (
    <div className="overview">
      <div className="overview-heading">
        <div>
          <h1 className="page-title">Ringkasan toko</h1>
          <p className="overview-context">{firstName ? `Halo, ${firstName}. ` : ""}Aktivitas penjualan hari ini.</p>
        </div>
        <time dateTime={today.toISOString().slice(0, 10)}>
          <CalendarBlank size={18} aria-hidden="true" />{businessDay}
        </time>
      </div>

      <dl className="metrics" aria-label="Ringkasan hari ini">
        <StatCard title="Penjualan hari ini" amount={revenue} currency icon={<Money size={19} />}>
          <span>Total transaksi selesai</span>
        </StatCard>
        <StatCard title="Transaksi selesai" amount={todayTxCount} icon={<Receipt size={19} />}>
          <span>Jumlah transaksi hari ini</span>
        </StatCard>
        <StatCard title="Perkiraan laba kotor" amount={todayProfit} currency icon={<ChartLineUp size={19} />}>
          <span>Harga barang − diskon − modal tercatat</span>
        </StatCard>
        <StatCard title="Produk aktif" amount={productCount} icon={<Package size={19} />}>
          <StockNotice />
        </StatCard>
      </dl>

      <RevenueChart days={last7Days} />

      <div className="overview-lists">
        <section aria-labelledby="top-items" className="overview-panel">
          <div className="overview-list-title">
            <h2 id="top-items">Produk terlaris</h2>
            <Link href="/products">Lihat produk <ArrowUpRight aria-hidden="true" size={15} /></Link>
          </div>
          {topSellingProducts.length === 0 ? (
            <p className="list-empty">Belum ada produk yang terjual hari ini.</p>
          ) : (
            <ol>
              {topSellingProducts.map((product, index) => (
                <li key={index}>
                  <span className="sale-rank" aria-hidden="true">{index + 1}</span>
                  <div>
                    <span>{product.name}</span>
                    <small>{product.quantity.toLocaleString("id-ID")} terjual</small>
                  </div>
                  <strong>{formatIDR(product.revenue)}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section aria-labelledby="last-sales" className="overview-panel">
          <div className="overview-list-title">
            <h2 id="last-sales">Transaksi terbaru</h2>
            <Link href="/transactions">Lihat semua <ArrowUpRight aria-hidden="true" size={15} /></Link>
          </div>
          {recentTxs.length === 0 ? (
            <p className="list-empty">Belum ada transaksi yang selesai.</p>
          ) : (
            <ul>
              {recentTxs.map(tx => (
                <li key={tx.id}>
                  <div>
                    <span>{tx.transactionNumber}</span>
                    <small><time dateTime={tx.createdAt.toISOString()}>{txTime.format(tx.createdAt)}</time> · {tx.cashier}</small>
                  </div>
                  <strong>{formatIDR(tx.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
