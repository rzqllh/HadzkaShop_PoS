import { redirect } from "next/navigation";
import { AdminNav } from "./admin-nav";
import { auth } from "@/auth";
import { PageTransition } from "@/components/page-transition";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role === "DEVELOPER") redirect("/developer");
  if (session.user.role !== "OWNER") redirect("/pos");

  return (
    <div className="shop-canvas admin-shell">
      <a href="#main" className="skip-link">Langsung ke konten</a>
      <AdminNav ownerName={session.user.name ?? null} />
      <main id="main" className="shop-main" tabIndex={-1}>
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
