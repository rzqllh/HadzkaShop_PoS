import { z } from "zod";
import { prisma } from "../src/server/db";
import { Prisma } from "../src/generated/prisma/client";
import { normalizeEmail } from "../src/server/modules/users/service";

async function main() {
  const env = z.object({
    BOOTSTRAP_OWNER_AUTH_ID: z.string().trim().min(1),
    BOOTSTRAP_OWNER_EMAIL: z.string().trim().email(),
    BOOTSTRAP_OWNER_NAME: z.string().trim().min(1),
  }).parse(process.env);
  if (env.BOOTSTRAP_OWNER_AUTH_ID === process.env.DEVELOPER_AUTH_SUBJECT?.trim()) {
    throw new Error("Akun developer tidak dapat digunakan sebagai akun owner toko.");
  }
  const email = normalizeEmail(env.BOOTSTRAP_OWNER_EMAIL);
  const authUsers = await prisma.$queryRaw<Array<{ id: string; email: string; role: string }>>(Prisma.sql`
    SELECT "id", "email", "role" FROM neon_auth."user" WHERE "id"::text = ${env.BOOTSTRAP_OWNER_AUTH_ID}
  `);
  const authUser = authUsers[0];
  if (!authUser || normalizeEmail(authUser.email) !== email || authUser.role !== "admin") {
    throw new Error("Buat akun owner dan tetapkan admin di Neon Console terlebih dahulu.");
  }
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.authUserId !== authUser.id || existing.role !== "OWNER" || !existing.isActive) {
        throw new Error("Identitas owner tidak cocok.");
      }
      return { ownerId: existing.id };
    }
    if (await tx.user.count() > 0 || await tx.shop.count() > 0) {
      throw new Error("Bootstrap ini hanya untuk database baru tanpa data.");
    }
    const shop = await tx.shop.create({ data: { name: "Hadzka Shop", timeZone: "Asia/Jakarta" } });
    const owner = await tx.user.create({
      data: { shopId: shop.id, authUserId: authUser.id, name: env.BOOTSTRAP_OWNER_NAME, email, role: "OWNER" },
    });
    return { ownerId: owner.id };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  console.info("owner_bootstrap_completed", result);
}
main().catch(() => {
  console.error("owner_bootstrap_failed");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
