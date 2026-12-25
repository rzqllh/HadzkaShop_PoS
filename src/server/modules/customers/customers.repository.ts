import type { PrismaClient } from "@/generated/prisma/client";
import type { CustomerCreate } from "./customers.schema";
export function customersRepository(db: Pick<PrismaClient, "customer">) {
  return {
    list: (shopId: string) => db.customer.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    detail: (shopId: string, id: string) => db.customer.findFirst({
      where: { id, shopId },
      include: { transactions: { where: { shopId }, orderBy: { createdAt: "desc" }, take: 50 } },
    }),
    create: (shopId: string, input: CustomerCreate) =>
      db.customer.create({ data: { shopId, ...input, email: input.email === "" ? undefined : input.email } }),
    update: (shopId: string, id: string, input: CustomerCreate) =>
      db.customer.updateMany({ where: { id, shopId }, data: { ...input, email: input.email === "" ? null : input.email } }),
    findUpdated: (shopId: string, id: string) => db.customer.findFirstOrThrow({ where: { id, shopId } }),
    remove: (shopId: string, id: string) => db.customer.deleteMany({ where: { id, shopId } }),
  };
}
export type CustomersRepository = ReturnType<typeof customersRepository>;
