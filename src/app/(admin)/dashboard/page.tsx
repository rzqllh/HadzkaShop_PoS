import { auth } from "@/auth";
import { getDashboard } from "@/server/modules/dashboard/dashboard.service";
import { prisma } from "@/server/db";
import { redirect } from "next/navigation";
import { DashboardView } from "@/features/dashboard";

export default async function DashboardPage() {
  const session = await auth();
  if (session?.user?.role !== "OWNER") redirect("/pos");

  const data = await getDashboard(prisma, session.user.shopId);
  return (
    <DashboardView
      name={session.user.name}
      today={data.today}
      timeZone={data.timeZone}
      revenue={data.revenue}
      todayTxCount={data.todayTxCount}
      todayProfit={data.todayProfit}
      productCount={data.productCount}
      last7Days={data.last7Days}
      topSellingProducts={data.topSellingProducts}
      recentTxs={data.recentTxs.map(({ id, transactionNumber, createdAt, cashier, total }) => ({
        id, transactionNumber, createdAt, cashier: cashier.name, total: Number(total),
      }))}
    />
  );
}
