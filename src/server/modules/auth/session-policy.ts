type ProviderSession = {
  user?: { id?: string; role?: unknown; emailVerified?: boolean; banned?: boolean | null } | null;
  session?: { userId?: string; expiresAt?: Date | string; impersonatedBy?: string | null } | null;
};

export function classifyProviderSession(data: ProviderSession | null | undefined, developerSubject: string | undefined, now = new Date()) {
  const user = data?.user;
  const session = data?.session;
  const expiry = session?.expiresAt ? new Date(session.expiresAt).getTime() : NaN;
  if (!user?.id || !session || session.userId !== user.id ||
      !Number.isFinite(expiry) || expiry <= now.getTime() ||
      user.banned || session.impersonatedBy) return "denied";
  if (developerSubject && user.id === developerSubject) {
    return user.role === "admin" && user.emailVerified ? "developer" : "denied";
  }
  return "business";
}
