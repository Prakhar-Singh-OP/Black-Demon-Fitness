import test from "node:test";
import assert from "node:assert/strict";
import { createPhonePeClient } from "./phonepe-provider.mjs";

test("createPhonePeClient reports unconfigured cleanly without env credentials", () => {
  const client = createPhonePeClient({ env: {} });
  assert.equal(client.isConfigured(), false);
  assert.equal(typeof client.verifyWebhookAuthorization, "function");
  assert.equal(typeof client.createCheckout, "function");
  assert.equal(typeof client.getOrderStatus, "function");
});

test("verifyWebhookAuthorization checks Basic Auth constant-time", () => {
  const client = createPhonePeClient({
    env: { PHONEPE_WEBHOOK_USERNAME: "hook_user", PHONEPE_WEBHOOK_PASSWORD: "hook_pass" },
  });
  const goodHeader = `Basic ${Buffer.from("hook_user:hook_pass").toString("base64")}`;
  assert.equal(client.verifyWebhookAuthorization(goodHeader), true);
  assert.equal(client.verifyWebhookAuthorization("Basic invalid"), false);
  assert.equal(client.verifyWebhookAuthorization(""), false);
});
