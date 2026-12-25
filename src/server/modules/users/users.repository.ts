import type { PrismaClient } from "@/generated/prisma/client";
export function listUsers(db: Pick<PrismaClient, "user">, shopId: string) {
    return db.user.findMany({
      where: { shopId: shopId, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
}
