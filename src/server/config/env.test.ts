import test from "node:test";
import assert from "node:assert/strict";
import { parseQrisEnv } from "./env";
const valid = {
  MIDTRANS_ENV: "sandbox", MIDTRANS_SERVER_KEY: "test", APP_URL: "https://pos.example.test",
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: "test", QRIS_ENABLED: "true",
  MIDTRANS_QRIS_ACTIVATED: "true", MIDTRANS_CALLBACKS_CONFIRMED: "true",
};
test("QRIS rejects missing callback approval and non-public URLs", () => {
  assert.equal(parseQrisEnv(valid)?.MIDTRANS_ENV, "sandbox");
  for (const APP_URL of ["not-a-url", "http://example.test", "https://localhost", "https://user:pass@example.test"]) {
    assert.equal(parseQrisEnv({ ...valid, APP_URL }), null);
  }
  assert.equal(parseQrisEnv({ ...valid, MIDTRANS_CALLBACKS_CONFIRMED: "false" }), null);
  assert.equal(parseQrisEnv({ ...valid, MIDTRANS_ENV: "staging" }), null);
  assert.equal(parseQrisEnv({ ...valid, MIDTRANS_SERVER_KEY: "" }), null);
});
