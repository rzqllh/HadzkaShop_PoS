import test from "node:test";
import assert from "node:assert/strict";
import { categoryNameSchema, categoryUpdateSchema, categoryFormSchema } from "./categories.schema";

test("category API retains existing input acceptance", () => {
  assert.equal(categoryNameSchema.safeParse({ name: "" }).success, false);
  assert.deepEqual(categoryNameSchema.parse({ name: "Food" }), { name: "Food" });
  assert.equal(categoryUpdateSchema.safeParse({ name: "Food" }).success, false);
  assert.deepEqual(categoryFormSchema.parse({ name: "Food", sortOrder: "2" }), { name: "Food", sortOrder: 2 });
  assert.deepEqual(categoryFormSchema.parse({ name: "Food" }), { name: "Food", sortOrder: 0 });
});
