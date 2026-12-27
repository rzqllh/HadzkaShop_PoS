import assert from "node:assert/strict";
import { test } from "node:test";
import { assertOwnerCleanupResult } from "./neon-auth-admin";

test("provider cleanup needs explicit successful deletion, not an absent error", ()=>{
  assert.equal(assertOwnerCleanupResult({data:{success:true},error:null}),true);
  assert.throws(()=>assertOwnerCleanupResult({data:{success:false},error:null}));
  assert.throws(()=>assertOwnerCleanupResult({data:{},error:null}));
  assert.throws(()=>assertOwnerCleanupResult({error:null}));
  assert.throws(()=>assertOwnerCleanupResult({data:{success:true},error:{message:"fixture"}}));
});
