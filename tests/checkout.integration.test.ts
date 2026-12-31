import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

import { checkoutWithDatabase } from "../src/server/modules/checkout/service";
import { submitCheckout } from "../src/server/modules/checkout/submit.service";
import { adjustInventory } from "../src/server/modules/inventory/service";
import { voidCashTransactionWithDatabase } from "../src/server/modules/transactions/void";

import { productsRepository } from "../src/server/modules/products/products.repository";
import { getPosCatalog, findCheckoutAttempt } from "../src/server/modules/checkout/pos.repository";
import { listTransactions } from "../src/server/modules/transactions/transactions.repository";
import { customersRepository } from "../src/server/modules/customers/customers.repository";
import { customersService } from "../src/server/modules/customers/customers.service";

import { categoryRepository, categoryService } from "../src/server/modules/categories";
import { lookupCopilotProduct } from "../src/server/modules/copilot/copilot.repository";
import { buildTransactionsCsv } from "../src/server/modules/transactions/transactions.service";

import { getDashboard } from "../src/server/modules/dashboard/dashboard.service";

const databaseUrl = process.env.TEST_DATABASE_URL;

if (!databaseUrl) {
  test("checkout PostgreSQL integration tests", { skip: "TEST_DATABASE_URL is not configured" }, () => {});
} else {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = new PrismaClient({ adapter: new PrismaPg(pool) });

  test.after(async () => {
    await db.$disconnect();
    await pool.end();
  });

  async function createFixture(stock = 1) {
    const shop = await db.shop.create({
      data: { name: `Shop ${randomUUID()}`, taxRate: 11, timeZone: "Asia/Jakarta" },
    });
    const cashier = await db.user.create({
      data: {
        shopId: shop.id,
        name: "Cashier",
        email: `${randomUUID()}@example.test`,
        role: "OWNER",
      },
    });
    const product = await db.product.create({
      data: {
        shopId: shop.id,
        name: "Last item",
        sku: randomUUID(),
        price: 10_000,
        stock,
      },
    });

    return { shop, cashier, product };
  }

  function cashInput(productId: string, clientRequestId = randomUUID()) {
    return {
      clientRequestId,
      items: [{ productId, quantity: 1 }],
      discount: null,
      taxRateOverride: "0",
      shippingCost: "0",
      paymentMethod: "CASH" as const,
      amountPaid: "10000",
    };
  }

  async function deleteFixtureShops(shopIds: string[]) {
    await db.transaction.deleteMany({ where: { shopId: { in: shopIds } } });
    await db.shop.deleteMany({ where: { id: { in: shopIds } } });
  }

  test("domain repositories preserve atomic stock movement and shop isolation", async () => {
    const first = await createFixture();
    const other = await createFixture();
    try {
      const repo = productsRepository(db);
      const product = await repo.createWithStock(first.shop.id, {
        name: "New product", sku: randomUUID(), price: 123,
      }, { userId: first.cashier.id, quantity: 4, mode: "ADD", reason: "test" });
      assert.equal(product.stock, 4);
      await repo.updateWithStock(first.shop.id, product.id, { name: "Updated product" },
        { userId: first.cashier.id, mode: "SET", quantity: 2, reason: "test" });
      await assert.rejects(() => repo.updateWithStock(other.shop.id, product.id, { name: "Wrong shop" },
        { userId: other.cashier.id, mode: "SET", quantity: 99, reason: "test" }));
      const [, products] = await getPosCatalog(db, first.shop.id);
      assert.equal(products.find(item => item.id === product.id)?.stock, 2);
      assert.equal(products.some(item => item.id === other.product.id), false);
      const customerRepo = customersRepository(db);
      const customer = await customerRepo.create(first.shop.id, { name: "Buyer" });
      assert.equal(await customersService(customerRepo).update(other.shop.id, { id: customer.id, name: "Wrong" }), null);
      assert.equal(await customersService(customerRepo).remove(other.shop.id, customer.id), false);
      assert.equal((await customersService(customerRepo).update(first.shop.id, { id: customer.id, name: "Updated buyer" }))?.name, "Updated buyer");
      await checkoutWithDatabase(db, { shopId: first.shop.id, userId: first.cashier.id }, cashInput(first.product.id));
      assert.equal((await listTransactions(db, first.shop.id, { status: "COMPLETED" })).totalCount, 1);
      assert.equal((await listTransactions(db, other.shop.id, { status: "COMPLETED" })).totalCount, 0);
    } finally {
      await deleteFixtureShops([first.shop.id, other.shop.id]);
    }
  });

  test("checkout request cannot be reused by another cashier or changed payment/cart", async () => {
    const fixture = await createFixture(5);
    try {
      const otherCashier = await db.user.create({ data: { shopId: fixture.shop.id, name: "Other", email: `${randomUUID()}@example.test`, role: "CASHIER" } });
      const intent = cashInput(fixture.product.id);
      const actor = { shopId: fixture.shop.id, userId: fixture.cashier.id };
      const first = await checkoutWithDatabase(db, actor, intent);
      await assert.rejects(() => checkoutWithDatabase(db, { ...actor, userId: otherCashier.id }, intent), /sudah digunakan/);
      await assert.rejects(() => checkoutWithDatabase(db, actor, { ...intent, paymentMethod: "QRIS", amountPaid: undefined }), /sudah digunakan/);
      await assert.rejects(() => checkoutWithDatabase(db, actor, { ...intent, items: [{ productId: fixture.product.id, quantity: 2 }], amountPaid: "20000" }), /sudah digunakan/);
      assert.equal((await checkoutWithDatabase(db, actor, intent)).transactionId, first.transactionId);
      assert.equal(await db.transaction.count({ where: { shopId: fixture.shop.id } }), 1);
    } finally { await deleteFixtureShops([fixture.shop.id]); }
  });

  test("read-only recovery returns a committed attempt only for its shop, cashier and method", async () => {
    const first = await createFixture();
    const other = await createFixture();
    try {
      const otherCashier = await db.user.create({ data: { shopId: first.shop.id, name: "Other", email: `${randomUUID()}@example.test`, role: "CASHIER" } });
      const intent = cashInput(first.product.id);
      const result = await checkoutWithDatabase(db, {shopId:first.shop.id,userId:first.cashier.id}, intent);
      const recovered = await findCheckoutAttempt(db, first.shop.id, first.cashier.id, intent.clientRequestId, "CASH");
      assert.equal(recovered?.id, result.transactionId);
      assert.equal(recovered?.status, "COMPLETED");
      assert.equal(await findCheckoutAttempt(db, first.shop.id, otherCashier.id, intent.clientRequestId, "CASH"), null);
      assert.equal(await findCheckoutAttempt(db, other.shop.id, other.cashier.id, intent.clientRequestId, "CASH"), null);
      assert.equal(await findCheckoutAttempt(db, first.shop.id, first.cashier.id, intent.clientRequestId, "QRIS"), null);
      assert.equal(await findCheckoutAttempt(db, first.shop.id, first.cashier.id, randomUUID(), "CASH"), null);
      assert.equal(await db.transaction.count({where:{shopId:first.shop.id}}), 1);
    } finally { await deleteFixtureShops([first.shop.id, other.shop.id]); }
  });

  test("category removal is scoped to its owning shop and protects active products", async () => {
    const first = await createFixture();
    const other = await createFixture();
    try {
      const category = await db.category.create({ data: { shopId: first.shop.id, name: "Existing" } });
      await db.product.update({ where: { id: first.product.id }, data: { categoryId: category.id } });
      const service = categoryService(categoryRepository(db));
      const foreign = await service.removeIfUnused(other.shop.id, category.id);
      assert.equal(foreign.success, false);
      assert.equal(!foreign.success && foreign.code, "NOT_FOUND");
      const inUse = await service.removeIfUnused(first.shop.id, category.id);
      assert.equal(inUse.success, false);
      assert.equal(!inUse.success && inUse.code, "CONFLICT");
      await db.product.update({ where: { id: first.product.id }, data: { isActive: false } });
      await db.product.update({ where: { id: other.product.id }, data: { categoryId: category.id } });
      const inconsistent = await service.removeIfUnused(first.shop.id, category.id);
      assert.equal(inconsistent.success, false);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: other.product.id } })).categoryId, category.id);
      await db.product.update({ where: { id: other.product.id }, data: { categoryId: null } });
      assert.equal((await service.removeIfUnused(first.shop.id, category.id)).success, true);
    } finally { await deleteFixtureShops([first.shop.id, other.shop.id]); }
  });

  test("Copilot resolves exact SKU but refuses ambiguous or archived stock targets", async () => {
    const fixture = await createFixture(2);
    try {
      const second = await db.product.create({ data: { shopId: fixture.shop.id, name: "Last item deluxe", sku: randomUUID(), price: 8000 } });
      assert.equal((await lookupCopilotProduct(db, fixture.shop.id, "Last")).kind, "ambiguous");
      const exact = await lookupCopilotProduct(db, fixture.shop.id, fixture.product.sku);
      assert.equal(exact.kind === "match" && exact.product.id, fixture.product.id);
      await db.product.update({ where: { id: second.id }, data: { isActive: false } });
      assert.equal((await lookupCopilotProduct(db, fixture.shop.id, second.sku)).kind, "notFound");
      await assert.rejects(() => adjustInventory(db, { shopId: fixture.shop.id, productId: second.id, userId: fixture.cashier.id,
        mode: "ADD", quantity: 5, reason: "test", requireActive: true }), /tidak ditemukan/);
    } finally { await deleteFixtureShops([fixture.shop.id]); }
  });

  test("transaction CSV reports sold units and escapes cashier text safely", async () => {
    const fixture = await createFixture(5);
    try {
      await db.user.update({ where: { id: fixture.cashier.id }, data: { name: '=Example, "cashier"' } });
      await checkoutWithDatabase(db, { shopId: fixture.shop.id, userId: fixture.cashier.id },
        { ...cashInput(fixture.product.id), items: [{ productId: fixture.product.id, quantity: 3 }], amountPaid: "30000" });
      const csv = await buildTransactionsCsv(db, fixture.shop.id);
      assert.match(csv, /Items Sold\r\n/);
      assert.ok(csv.includes(`"'=Example, ""cashier"""`));
      assert.ok(csv.endsWith(",3"));
    } finally { await deleteFixtureShops([fixture.shop.id]); }
  });

  test("dashboard and transaction filters use shop business date across UTC midnight", async () => {
    const fixture = await createFixture(5);
    try {
      const actor = { shopId: fixture.shop.id, userId: fixture.cashier.id };
      await checkoutWithDatabase(db, actor, cashInput(fixture.product.id), new Date("2026-12-24T16:50:00.000Z"));
      await checkoutWithDatabase(db, actor, cashInput(fixture.product.id), new Date("2026-12-24T17:05:00.000Z"));
      const dashboard = await getDashboard(db, fixture.shop.id, new Date("2026-12-24T17:10:00.000Z"));
      assert.equal(dashboard.todayTxCount, 1);
      assert.equal(dashboard.revenue, 10000);
      assert.equal(dashboard.last7Days.at(-1)?.revenue, 10000);
      assert.equal((await listTransactions(db, fixture.shop.id, { startDate: "2026-12-25", endDate: "2026-12-25" })).totalCount, 1);
    } finally { await deleteFixtureShops([fixture.shop.id]); }
  });

  test("two parallel cash checkouts for the last unit produce one sale", async () => {
    const fixture = await createFixture();
    try {
      const results = await Promise.allSettled([
        checkoutWithDatabase(
          db,
          { shopId: fixture.shop.id, userId: fixture.cashier.id },
          cashInput(fixture.product.id),
        ),
        checkoutWithDatabase(
          db,
          { shopId: fixture.shop.id, userId: fixture.cashier.id },
          cashInput(fixture.product.id),
        ),
      ]);

      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(results.filter((result) => result.status === "rejected").length, 1);

      const [product, sales, movements] = await Promise.all([
        db.product.findUniqueOrThrow({ where: { id: fixture.product.id } }),
        db.transaction.count({
          where: { shopId: fixture.shop.id, status: "COMPLETED" },
        }),
        db.stockMovement.count({
          where: { shopId: fixture.shop.id, type: "SALE" },
        }),
      ]);
      assert.equal(product.stock, 0);
      assert.equal(product.reservedStock, 0);
      assert.equal(sales, 1);
      assert.equal(movements, 1);
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });

  test("parallel retries with one clientRequestId return one transaction", async () => {
    const fixture = await createFixture(2);
    const clientRequestId = randomUUID();
    try {
      const [first, second] = await Promise.all([
        checkoutWithDatabase(
          db,
          { shopId: fixture.shop.id, userId: fixture.cashier.id },
          cashInput(fixture.product.id, clientRequestId),
        ),
        checkoutWithDatabase(
          db,
          { shopId: fixture.shop.id, userId: fixture.cashier.id },
          cashInput(fixture.product.id, clientRequestId),
        ),
      ]);

      assert.equal(first.transactionId, second.transactionId);
      assert.equal(
        await db.transaction.count({
          where: { shopId: fixture.shop.id, clientRequestId },
        }),
        1,
      );
      assert.equal(
        await db.stockMovement.count({
          where: { shopId: fixture.shop.id, type: "SALE" },
        }),
        1,
      );
      assert.equal(
        (await db.product.findUniqueOrThrow({ where: { id: fixture.product.id } })).stock,
        1,
      );
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });


  test("cash retry after a committed response is lost preserves receipt date, ledger and stock", async () => {
    const fixture = await createFixture(3);
    try {
      const customer = await db.customer.create({ data: { shopId: fixture.shop.id, name: "Pembeli 🎁" } });
      const actor = { shopId: fixture.shop.id, userId: fixture.cashier.id };
      const intent = { ...cashInput(fixture.product.id), customerId: customer.id, note: "Titip 🎁" };
      const beforeMidnight = new Date("2026-12-24T16:59:59.000Z");
      // The client has sent this intent, but never received the first response.
      await checkoutWithDatabase(db, actor, intent, beforeMidnight);

      const retry = await submitCheckout(db, actor, intent, false);
      const stored = await db.transaction.findFirstOrThrow({ where: { shopId: fixture.shop.id, clientRequestId: intent.clientRequestId } });
      const afterMidnight = new Date("2026-12-24T17:00:00.000Z");

      assert.equal(retry.success, true);
      assert.equal(retry.status, "COMPLETED");
      assert.equal(retry.transactionId, stored.id);
      assert.equal(retry.transactionNumber, "TXN-20261224-0001");
      assert.equal(stored.businessDate.toISOString(), "2026-12-24T00:00:00.000Z");
      assert.equal(stored.note, intent.note);
      assert.equal(await db.transaction.count({ where: { shopId: fixture.shop.id } }), 1);
      assert.equal(await db.stockMovement.count({ where: { shopId: fixture.shop.id, type: "SALE" } }), 1);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: fixture.product.id } })).stock, 2);
      const updatedCustomer = await db.customer.findUniqueOrThrow({ where: { id: customer.id } });
      assert.equal(updatedCustomer.loyaltyPoints, 1);
      assert.equal(updatedCustomer.totalSpent.toString(), "10000");

      const next = await checkoutWithDatabase(db, actor, cashInput(fixture.product.id), afterMidnight);
      assert.equal(next.transactionNumber, "TXN-20261225-0001");
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });

  test("checkout rejects products and customers owned by another shop", async () => {
    const own = await createFixture();
    const foreign = await createFixture();
    const foreignCustomer = await db.customer.create({
      data: { shopId: foreign.shop.id, name: "Foreign customer" },
    });

    try {
      await assert.rejects(() =>
        checkoutWithDatabase(
          db,
          { shopId: own.shop.id, userId: own.cashier.id },
          cashInput(foreign.product.id),
        ),
      );
      await assert.rejects(() =>
        checkoutWithDatabase(
          db,
          { shopId: own.shop.id, userId: own.cashier.id },
          { ...cashInput(own.product.id), customerId: foreignCustomer.id },
        ),
      );

      assert.equal(await db.transaction.count({ where: { shopId: own.shop.id } }), 0);
      assert.equal(
        (await db.product.findUniqueOrThrow({ where: { id: own.product.id } })).stock,
        1,
      );
    } finally {
      await deleteFixtureShops([own.shop.id, foreign.shop.id]);
    }
  });

  test("QRIS reservation blocks a cash checkout from overselling stock", async () => {
    const fixture = await createFixture();
    try {
      const qris = await checkoutWithDatabase(
        db,
        { shopId: fixture.shop.id, userId: fixture.cashier.id },
        {
          ...cashInput(fixture.product.id),
          clientRequestId: randomUUID(),
          paymentMethod: "QRIS",
          amountPaid: undefined,
        },
      );
      assert.equal(qris.status, "CREATING_PAYMENT");

      await assert.rejects(() =>
        checkoutWithDatabase(
          db,
          { shopId: fixture.shop.id, userId: fixture.cashier.id },
          cashInput(fixture.product.id),
        ),
      );

      const product = await db.product.findUniqueOrThrow({
        where: { id: fixture.product.id },
      });
      assert.equal(product.stock, 1);
      assert.equal(product.reservedStock, 1);
      assert.equal(
        await db.stockMovement.count({ where: { shopId: fixture.shop.id } }),
        0,
      );
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });

  test("manual subtraction cannot consume reserved stock", async () => {
    const fixture = await createFixture(2);
    await db.product.update({
      where: { id: fixture.product.id },
      data: { reservedStock: 1 },
    });

    try {
      await assert.rejects(() =>
        adjustInventory(db, {
          shopId: fixture.shop.id,
          productId: fixture.product.id,
          userId: fixture.cashier.id,
          mode: "SUBTRACT",
          quantity: 2,
          reason: "Damaged",
        }),
      );

      await adjustInventory(db, {
        shopId: fixture.shop.id,
        productId: fixture.product.id,
        userId: fixture.cashier.id,
        mode: "SUBTRACT",
        quantity: 1,
        reason: "Damaged",
      });
      const product = await db.product.findUniqueOrThrow({
        where: { id: fixture.product.id },
      });
      assert.equal(product.stock, 1);
      assert.equal(product.reservedStock, 1);
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });

  test("cash void reverses stock, ledger, and loyalty exactly once", async () => {
    const fixture = await createFixture(2);
    const customer = await db.customer.create({
      data: { shopId: fixture.shop.id, name: "Loyal customer" },
    });

    try {
      const checkout = await checkoutWithDatabase(
        db,
        { shopId: fixture.shop.id, userId: fixture.cashier.id },
        { ...cashInput(fixture.product.id), customerId: customer.id },
      );
      await voidCashTransactionWithDatabase(db, {
        transactionId: checkout.transactionId,
        shopId: fixture.shop.id,
        ownerId: fixture.cashier.id,
      });
      await assert.rejects(() =>
        voidCashTransactionWithDatabase(db, {
          transactionId: checkout.transactionId,
          shopId: fixture.shop.id,
          ownerId: fixture.cashier.id,
        }),
      );

      const [transaction, product, updatedCustomer, refunds] = await Promise.all([
        db.transaction.findUniqueOrThrow({
          where: { id: checkout.transactionId },
        }),
        db.product.findUniqueOrThrow({ where: { id: fixture.product.id } }),
        db.customer.findUniqueOrThrow({ where: { id: customer.id } }),
        db.stockMovement.count({
          where: {
            referenceId: checkout.transactionId,
            type: "REFUND",
          },
        }),
      ]);
      assert.equal(transaction.status, "CANCELLED");
      assert.equal(product.stock, 2);
      assert.equal(refunds, 1);
      assert.equal(updatedCustomer.loyaltyPoints, 0);
      assert.equal(updatedCustomer.totalSpent.toString(), "0");
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });

  test("QRIS transactions cannot use the cash void flow", async () => {
    const fixture = await createFixture();
    try {
      const checkout = await checkoutWithDatabase(
        db,
        { shopId: fixture.shop.id, userId: fixture.cashier.id },
        {
          ...cashInput(fixture.product.id),
          paymentMethod: "QRIS",
          amountPaid: undefined,
        },
      );

      await assert.rejects(() =>
        voidCashTransactionWithDatabase(db, {
          transactionId: checkout.transactionId,
          shopId: fixture.shop.id,
          ownerId: fixture.cashier.id,
        }),
      );
      assert.equal(
        (
          await db.product.findUniqueOrThrow({
            where: { id: fixture.product.id },
          })
        ).reservedStock,
        1,
      );
    } finally {
      await deleteFixtureShops([fixture.shop.id]);
    }
  });
}
