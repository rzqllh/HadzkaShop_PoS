import { getNeonAuth } from "@/lib/neon-auth";
import { prisma } from "@/server/db";
import { resolveAppIdentity } from "@/server/modules/auth/identity";

export async function auth() {
  const { data, error } = await getNeonAuth().getSession({
    query: { disableCookieCache: true },
  });
  if (error || !data?.user?.id) return null;

  const appUser = await resolveAppIdentity(prisma, data.user.id);
  if (!appUser) return null;
  return { user: {
    id: appUser.id,
    email: appUser.email,
    name: appUser.name,
    role: appUser.role,
    shopId: appUser.shopId,
  } };
}
