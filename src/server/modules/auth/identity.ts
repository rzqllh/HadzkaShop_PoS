import type { PrismaClient } from "@/generated/prisma/client";

export async function resolveAppIdentity(
  db: PrismaClient,
  authUserId: string,
) {
  return db.user.findFirst({
    where: {
      authUserId,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      shopId: true,
    },
  });
}

// Only the trusted fresh server auth path calls this after immutable identity resolution.
export async function recordOwnerLogin(
  db: PrismaClient,
  owner: { authUserId: string; email: string },
) {
  await db.ownerInvitationDraft.updateMany({
    where: { authUserId: owner.authUserId, email: owner.email.trim().toLowerCase(), firstOwnerLoginAt: null, state: { in: ["PROVISIONED", "SENDING", "REQUESTED"] }, cancelledAt: null },
    data: { firstOwnerLoginAt: new Date() },
  });
}
