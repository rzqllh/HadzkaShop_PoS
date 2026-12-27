import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "@/generated/prisma/client";
import { createStaffWithDatabase, updateUserProfileWithDatabase, type AuthAdminGateway } from "@/server/modules/users/service";

test("owner cannot create or promote an owner account", async()=>{
  const owner = { id:"fixture-owner", role:"OWNER" };
  let sideEffects=0;
  const db = {
    user:{findFirst:async()=>owner,findUnique:async()=>null},
    $transaction:async(fn:(t:unknown)=>Promise<unknown>)=>fn({ $queryRaw:async()=>[], user:{findFirst:async()=>owner,update:async()=>{sideEffects++}} })
  } as unknown as PrismaClient;
  const gateway={createUser:async()=>{sideEffects++;return {user:{id:"fixture"}}}} as unknown as AuthAdminGateway;
  await assert.rejects(createStaffWithDatabase(db,gateway,{actorId:owner.id,shopId:"fixture-shop",input:{name:"Fixture",email:"fixture@example.test",password:"never-sent",role:"OWNER"}}),/developer/);
  await assert.rejects(updateUserProfileWithDatabase(db,{actorId:owner.id,shopId:"fixture-shop",userId:"fixture",name:"Fixture",role:"OWNER"}),/developer/);
  assert.equal(sideEffects,0);
});
