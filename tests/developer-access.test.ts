import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client";

test("developer is denied at all operational tRPC router boundaries without database calls", async () => {
  process.env.DATABASE_URL ??= "postgresql://fixture:fixture@localhost:5432/fixture";
  const { appRouter } = await import("../src/server/api/root");
  const db = new Proxy({}, { get(){ throw new Error("Unexpected database access") } }) as PrismaClient;
  const makeCaller = (role: "DEVELOPER"|"OWNER"|"CASHIER") => role === "DEVELOPER"
    ? appRouter.createCaller({ db, headers: new Headers(), session: { user: { id:"developer-fixture", email:"developer@example.test", name:"Fixture developer", role, shopId:null } } })
    : appRouter.createCaller({ db, headers: new Headers(), session: { user: { id:"business-fixture", email:"business@example.test", name:"Fixture business", role, shopId:"shop-fixture" } } });
  const caller = makeCaller("DEVELOPER");
  const denied = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "FORBIDDEN";
  for (const operation of [
    ()=>caller.shop.getSettings(),
    ()=>caller.categories.getAll(),
    ()=>caller.products.getAll(),
    ()=>caller.products.delete({id:"fixture-product"}),
    ()=>caller.users.getAll(),
    ()=>caller.customers.getAll(),
    ()=>caller.stockMovements.getAll({}),
  ]) await assert.rejects(operation,denied);
  await assert.rejects(makeCaller("CASHIER").users.getAll(),denied);
});
