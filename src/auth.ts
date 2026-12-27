import { getNeonAuth } from "@/lib/neon-auth";
import { prisma } from "@/server/db";
import { readDeveloperSubject } from "@/server/config/env";
import { classifyProviderSession } from "@/server/modules/auth/session-policy";
import { resolveAppIdentity, recordOwnerLogin } from "@/server/modules/auth/identity";

export async function auth() {
  const { data, error } = await getNeonAuth().getSession({
    query: { disableCookieCache: true },
  });
  if (error || !data?.user?.id) return null;
  const kind = classifyProviderSession(data, readDeveloperSubject());
  if (kind === "denied") return null;
  if (kind === "developer") return { user: {
    id: data.user.id,
    email: data.user.email,
    name: data.user.name,
    role: "DEVELOPER" as const,
    shopId: null,
  } };

  const appUser = await resolveAppIdentity(prisma, data.user.id);
  if (!appUser) return null;
  if (appUser.role === "OWNER" && data.user.email.trim().toLowerCase() === appUser.email.trim().toLowerCase()) {
    await recordOwnerLogin(prisma, { authUserId: data.user.id, email: appUser.email });
  }
  return { user: {
    id: appUser.id,
    email: appUser.email,
    name: appUser.name,
    role: appUser.role,
    shopId: appUser.shopId,
  } };
}
