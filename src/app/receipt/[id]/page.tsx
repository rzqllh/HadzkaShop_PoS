import { auth } from "@/auth";
import { getReceipt } from "@/server/modules/transactions/receipt.repository";
import { prisma } from "@/server/db";
import { notFound, redirect } from "next/navigation";
import { ReceiptClient } from "@/features/receipt";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "DEVELOPER") redirect("/developer");
  
  const { id } = await params;
  
  const transaction = await getReceipt(prisma, session.user.shopId, id);

  if (!transaction) notFound();

  return <ReceiptClient transaction={transaction as any /* eslint-disable-line @typescript-eslint/no-explicit-any */} />;
}
