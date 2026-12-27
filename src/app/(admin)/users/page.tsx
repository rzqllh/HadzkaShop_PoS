import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { UsersClient } from "@/features/users";
import { api, HydrateClient } from "@/trpc/server";

export default async function UsersPage() {
  const session = await auth();
  if (session?.user?.role !== "OWNER") redirect("/pos");

  await api.users.getAll.prefetch();

  return (
    <HydrateClient>
      <div className="p-6 h-full flex flex-col">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Pengguna</h1>
            <p className="text-base text-muted-foreground mt-2">
              Kelola akun kasir toko. Akun pemilik dikelola developer.
            </p>
          </div>
        </div>
        <UsersClient currentUserId={session.user.id} />
      </div>
    </HydrateClient>
  );
}
