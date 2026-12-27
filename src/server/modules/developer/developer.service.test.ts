import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@/generated/prisma/client";
import { cancelOwnerDraft, listOwnerDrafts, prepareOwnerDraft, revokeOwnerAccess, requestOwnerInvite } from "./developer.service";

const actor = { id: "fixture-developer", role: "DEVELOPER" };
const draft = { name: " Fixture ", email: " OWNER@example.test ", shopName: "Fixture shop" };
const fixtureId = "de3be62e-357b-4db0-9025-19480c68313d";
test("only a developer can prepare, list or cancel drafts", async () => {
  const offLimits = {} as PrismaClient;
  for (const role of ["OWNER", "CASHIER", ""]) {
    await assert.rejects(prepareOwnerDraft(offLimits, { id:"fixture", role }, draft), /developer/);
    await assert.rejects(listOwnerDrafts(offLimits, { id:"fixture", role }), /developer/);
    await assert.rejects(cancelOwnerDraft(offLimits, { id:"fixture", role }, fixtureId), /developer/);
    await assert.rejects(revokeOwnerAccess(offLimits, { id:"fixture", role }, fixtureId), /developer/);
  }
});
test("draft normalizes email and stores only metadata; existing user denied", async () => {
  let found = false;
  let inserted = 0;
  const db = { user: { findUnique: async()=>found ? {id:"fixture"}: null }, ownerInvitationDraft: { create: async (input: unknown)=>{inserted++; return input} } } as unknown as PrismaClient;
  const result = await prepareOwnerDraft(db, actor, draft);
  assert.deepEqual(result, { data: { email:"owner@example.test", name:"Fixture", shopName:"Fixture shop", createdBy:"fixture-developer" } });
  found = true;
  await assert.rejects(prepareOwnerDraft(db, actor, draft), /terhubung/);
  await assert.rejects(prepareOwnerDraft(db, actor, {...draft,email:"not-email"}));
  assert.equal(inserted,1);
});
test("developer cannot disable the last owner; second owner access revokes and audits", async () => {
  let count = 1, updates = 0, audits = 0, locked = false, pending = false;
  const tx = {
    user: { findFirst: async()=>({shopId:"fixture-shop"}), findMany: async()=> { assert.equal(locked,true); return count > 1 ? [{authUserId:"fixture-replacement"}] : []; }, updateMany: async()=>{updates++; return {count:1}} },
    $queryRaw: async()=>{ locked=true },
    ownerInvitationDraft: { findMany: async()=>pending ? [{authUserId:"fixture-replacement"}] : [] },
    ownerAccessAudit: { create: async (input: {data:Record<string,string>})=>{ audits++; assert.equal(input.data.actorId,actor.id); assert.equal(input.data.ownerUserId,fixtureId); } }
  };
  const db = {$transaction: async(fn:(value: typeof tx)=>Promise<unknown>)=>fn(tx)} as unknown as PrismaClient;
  await assert.rejects(revokeOwnerAccess(db,actor,fixtureId), /terakhir/);
  assert.equal(updates,0); assert.equal(audits,0);
  count = 2; pending = true;
  await assert.rejects(revokeOwnerAccess(db,actor,fixtureId), /terakhir/);
  assert.equal(updates,0);
  pending = false;
  await revokeOwnerAccess(db,actor,fixtureId);
  assert.equal(updates,1); assert.equal(audits,1);
});

test("disabled provider gate and unauthorized actor never call gateway", async () => {
  let calls = 0;
  const gateway = {
    createPasswordlessOwner: async()=>{calls++; return "fixture-provider-owner"},
    removeUnlinkedUser: async()=>{calls++; return true},
    requestPasswordSetup: async()=>{calls++},
  };
  const db = {} as PrismaClient;
  await assert.rejects(requestOwnerInvite(db, actor, fixtureId, null, gateway), /verifikasi/i);
  await assert.rejects(requestOwnerInvite(db, {id:"fixture",role:"OWNER"}, fixtureId, {redirectTo:"https://fixture.example.test/reset-password"}, gateway), /developer/);
  assert.equal(calls,0);
});

test("passwordless create and retry reset request reuse one provider identity", async () => {
  let createCalls = 0, resetCalls = 0, removeCalls = 0, failSend = true;
  const state = { id:fixtureId, email:"owner@example.test", name:"Fixture owner", shopName:"Fixture shop", cancelledAt:null, state:"DRAFT", authUserId:null as string|null };
  let linked: { id:string }|null=null;
  const store = {
    findUnique: async()=>({...state}),
    updateMany: async({where,data}: {where:{state?:string | {in:string[]}},data:Partial<typeof state>})=>{
      const match=typeof where.state === "string" ? state.state === where.state : where.state?.in.includes(state.state);
      if (!match) return {count:0};
      Object.assign(state,data);return {count:1};
    },
    update: async({data}: {data:Partial<typeof state>})=>{Object.assign(state,data);return {...state}},
  };
  const user = {create: async ({data}: {data:{authUserId:string}})=>{assert.equal(data.authUserId,"fixture-provider-owner");linked={id:"fixture-linked"}}, findFirst: async()=>linked, findUnique: async()=>linked};
  const tx = {ownerInvitationDraft:store,user,shop:{findMany:async()=>[],create:async()=>({id:"fixture-shop",name:"Fixture shop"})}};
  const db = {ownerInvitationDraft:store,user,$transaction:async(fn:(value:typeof tx)=>Promise<unknown>)=>fn(tx)} as unknown as PrismaClient;
  const gateway = {
    createPasswordlessOwner: async(input: {email:string;name:string})=>{createCalls++;assert.deepEqual(input,{email:"owner@example.test",name:"Fixture owner"});return "fixture-provider-owner"},
    removeUnlinkedUser: async()=>{removeCalls++; return true},
    requestPasswordSetup: async(email:string,url:string)=>{resetCalls++;assert.equal(email,"owner@example.test");assert.equal(url,"https://fixture.example.test/reset-password");if(failSend)throw Error("fixture unavailable")},
  };
  const config={redirectTo:"https://fixture.example.test/reset-password"};
  await assert.rejects(requestOwnerInvite(db, actor, fixtureId, config, gateway),/Coba ulangi/);
  assert.equal(state.state,"PROVISIONED"); assert.equal(createCalls,1);
  failSend=false;
  await requestOwnerInvite(db, actor, fixtureId, config, gateway);
  assert.equal(state.state,"REQUESTED"); assert.equal(createCalls,1);assert.equal(resetCalls,2);assert.equal(removeCalls,0);
});

test("unconfirmed provider cleanup never reopens draft for blind retry", async()=>{
  const row = { id:fixtureId, email:"owner@example.test", name:"Fixture owner", shopName:"Fixture shop", cancelledAt:null, state:"DRAFT", authUserId:null as string|null };
  let creates=0, deletes=0, sends=0;
  const store={
    findUnique:async()=>({...row}),
    updateMany:async({where,data}:{where:{state:string};data:Partial<typeof row>})=>{
      if(row.state!==where.state)return {count:0};Object.assign(row,data);return {count:1}
    },
  };
  const db={ownerInvitationDraft:store,user:{findUnique:async()=>null},$transaction:async()=>{throw Error("fixture transaction failure")}} as unknown as PrismaClient;
  const gateway={
    createPasswordlessOwner:async()=>{creates++;return "fixture-unlinked"},
    removeUnlinkedUser:async()=>{deletes++;return false},
    requestPasswordSetup:async()=>{sends++},
  };
  const config={redirectTo:"https://fixture.example.test/reset-password"};
  await assert.rejects(requestOwnerInvite(db,actor,fixtureId,config,gateway),/Aktivasi/);
  assert.equal(row.state,"REVIEW_REQUIRED");
  assert.equal(row.authUserId,"fixture-unlinked");
  await assert.rejects(requestOwnerInvite(db,actor,fixtureId,config,gateway),/diperiksa/);
  assert.deepEqual({creates,deletes,sends},{creates:1,deletes:1,sends:0});
});
