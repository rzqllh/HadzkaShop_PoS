import test from "node:test";
import assert from "node:assert/strict";
import { allowsAuthRoute } from "./auth-route-policy";

test("only sign-in, session, logout and recovery are exposed to browsers", () => {
  for (const path of [["sign-in", "email"], ["sign-out"], ["request-password-reset"], ["reset-password"]]) {
    assert.ok(allowsAuthRoute("POST", path));
  }
  assert.ok(allowsAuthRoute("GET", ["get-session"]));
  assert.ok(allowsAuthRoute("GET", ["reset-password", "example-token"]));
});
test("the browser cannot proxy signup, administrative operations, impersonation or mutations outside the flow", () => {
  for (const path of [["sign-up", "email"], ["admin", "create-user"], ["admin", "set-role"], ["admin", "impersonate-user"], ["delete-user"], ["update-user"], ["reset-password", ".."]]) {
    assert.equal(allowsAuthRoute("POST", path), false);
    assert.equal(allowsAuthRoute("GET", path), false);
  }
  assert.equal(allowsAuthRoute("DELETE", ["sign-out"]), false);
});
