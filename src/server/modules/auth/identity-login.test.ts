import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@/generated/prisma/client";
import { recordOwnerLogin } from "./identity";

test("confirmed owner login marks only the exact immutable linked invitation", async () => {
  let writes=0;
  const db={ownerInvitationDraft:{updateMany:async(input:{where:Record<string,unknown>;data:{firstOwnerLoginAt:Date}})=>{
    writes++;
    assert.deepEqual(input.where,{authUserId:"fixture-owner",email:"owner@example.test",firstOwnerLoginAt:null,state:{in:["PROVISIONED","SENDING","REQUESTED"]},cancelledAt:null});
    assert.ok(input.data.firstOwnerLoginAt instanceof Date);
    return {count:1};
  }}} as unknown as PrismaClient;
  await recordOwnerLogin(db,{authUserId:"fixture-owner",email:" Owner@example.test "});
  assert.equal(writes,1);
});
