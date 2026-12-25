import test from "node:test";
import assert from "node:assert/strict";
import { parseCopilotMessages } from "./copilot.schema";
test("copilot only accepts valid UI messages before model invocation", async () => {
  assert.equal(await parseCopilotMessages(null), null);
  assert.equal(await parseCopilotMessages({ messages: [] }), null);
  assert.equal(await parseCopilotMessages({ messages: [{ role: "invalid" }] }), null);
  const messages = [{ id: "user-1", role: "user", parts: [{ type: "text", text: "Stock?" }] }];
  assert.deepEqual(await parseCopilotMessages({ messages }), messages);
});
