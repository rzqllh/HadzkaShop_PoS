import type { PrismaClient } from "@/generated/prisma/client";
import { loadDashboardRows } from "./dashboard.repository";
export async function getDashboard(db: PrismaClient, shopId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [productCount, todayTxCount, todayRevenueObj, recentTxs, weekTxs, todayFullTxs] = await loadDashboardRows(db, shopId, today, sevenDaysAgo);
  const revenue = Number(todayRevenueObj._sum.total ?? 0);

  let todayProfit = 0;
  const productSalesMap = new Map<string, { name: string; quantity: number; revenue: number }>();

  for (const tx of todayFullTxs) {
    const cogs = tx.items.reduce((acc, item) => acc + (Number(item.costPrice || 0) * item.quantity), 0);
    const netRevenue = Number(tx.subtotal) - Number(tx.discountAmount);
    todayProfit += (netRevenue - cogs);

    for (const item of tx.items) {
      if (!item.product) continue;
      const existing = productSalesMap.get(item.product.name) || { name: item.product.name, quantity: 0, revenue: 0 };
      existing.quantity += item.quantity;
      existing.revenue += Number(item.subtotal);
      productSalesMap.set(item.product.name, existing);
    }
  }

  const topSellingProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  // Calculate 7 days revenue map
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sevenDaysAgo);
    d.setDate(d.getDate() + i);
    return {
      date: d,
      label: d.toLocaleDateString("id-ID", { weekday: "short" }),
      revenue: 0,
    };
  });

  for (const tx of weekTxs) {
    const txDateStr = tx.createdAt.toISOString().split('T')[0];
    const day = last7Days.find((d) => d.date.toISOString().split('T')[0] === txDateStr);
    if (day) day.revenue += Number(tx.total);
  }

  const maxRevenue = Math.max(...last7Days.map((d) => d.revenue), 1);

  return { productCount, todayTxCount, revenue, todayProfit, topSellingProducts, last7Days, maxRevenue, recentTxs };
}
