import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProviderSession } from "./session-policy";

const now = new Date("2026-01-01T00:00:00Z");
const future = new Date("2026-01-02T00:00:00Z");
const data = { user: { id: "fixture-dev", role: "admin", banned: false, emailVerified: true }, session: { userId: "fixture-dev", expiresAt: future, impersonatedBy: null } };
test("developer is exact configured subject and provider admin, independent of email", () => {
  assert.equal(classifyProviderSession(data, "fixture-dev", now), "developer");
  assert.equal(classifyProviderSession(data, undefined, now), "business");
  assert.equal(classifyProviderSession(data, "fixture-other", now), "business");
  assert.equal(classifyProviderSession({...data, user: {...data.user, role: "user"}}, "fixture-dev", now), "denied");
});
test("revoked, expired, banned or impersonated sessions are denied", () => {
  assert.equal(classifyProviderSession({...data,session: null}, "fixture-dev", now), "denied");
  assert.equal(classifyProviderSession({...data,session:{...data.session,expiresAt:now}}, "fixture-dev", now), "denied");
  assert.equal(classifyProviderSession({...data,session:{...data.session,userId:"other"}}, "fixture-dev", now), "denied");
  assert.equal(classifyProviderSession({...data,session:{...data.session,impersonatedBy:"other"}}, "fixture-dev", now), "denied");
  assert.equal(classifyProviderSession({...data,user:{...data.user,banned:true}}, "fixture-dev", now), "denied");
  assert.equal(classifyProviderSession({...data,user:{...data.user,emailVerified:false}}, "fixture-dev", now), "denied");
});

test("business sessions expire exactly at the UTC deadline, independent of browser timezone", () => {
  const business = {
    ...data,
    user: { ...data.user, role: "user" },
    session: { ...data.session, expiresAt: "2026-01-01T07:00:00+07:00" },
  };
  assert.equal(classifyProviderSession(business, undefined, new Date("2025-12-31T23:59:59.999Z")), "business");
  assert.equal(classifyProviderSession(business, undefined, now), "denied");
  assert.equal(classifyProviderSession({ ...business, session: { ...business.session, expiresAt: "invalid" } }, undefined, now), "denied");
});
