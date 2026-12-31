import { createHash } from "node:crypto";
import { auth } from "@/auth";
import { getPosCatalog } from "@/server/modules/checkout/pos.repository";
import { prisma } from "@/server/db";
import { redirect } from "next/navigation";
import { POSTerminal } from "@/features/pos";
import { submitTransaction, recoverCheckoutAttempt } from "./actions";
import { qrisDisabledReason, qrisEnabled, qrisSnapScript, qrisClientKey } from "@/server/config/features";
import Script from "next/script";

export default async function POSPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role === "DEVELOPER") redirect("/developer");

  const shopId = session.user.shopId;
  const recoveryScope = createHash("sha256").update(JSON.stringify([shopId, session.user.id])).digest("hex");

  const [shop, products, categories, customers] = await getPosCatalog(prisma, shopId);

  if (!shop) redirect("/login");

  return (
    <>
      {qrisEnabled && (
        <Script
          src={qrisSnapScript}
          data-client-key={qrisClientKey}
          strategy="afterInteractive"
        />
      )}
      <POSTerminal
      key={recoveryScope}
      submitTransactionAction={submitTransaction}
      recoverCheckoutAction={recoverCheckoutAttempt}
      recoveryScope={recoveryScope}
      shop={{ ...shop, taxRate: Number(shop.taxRate) }}
      products={products.map(({ reservedStock, ...product }) => ({
        ...product,
        stock: product.stock - reservedStock,
        price: Number(product.price),
        costPrice: product.costPrice ? Number(product.costPrice) : null,
      }))}
      categories={categories}
      customers={customers}
      cashierName={session.user.name ?? "Cashier"}
      cashierRole={session.user.role as string}
      qrisEnabled={qrisEnabled}
      qrisDisabledReason={qrisDisabledReason}
      />
    </>
  );
}
