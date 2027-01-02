import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { normalizeWhatsAppPhone, verifyWebhookSignature } from "./whatsapp-provider.mjs";

test("normalizeWhatsAppPhone normalizes Indian and international formats", () => {
  assert.equal(normalizeWhatsAppPhone("9876543210", "91"), "919876543210");
  assert.equal(normalizeWhatsAppPhone("+91 98765-43210", "91"), "919876543210");
  assert.equal(normalizeWhatsAppPhone("09876543210", "91"), "919876543210");
  assert.equal(normalizeWhatsAppPhone("123", "91"), "");
});

test("verifyWebhookSignature validates HMAC-SHA256 safely", () => {
  const secret = "test-secret";
  const body = Buffer.from(JSON.stringify({ hello: "world" }));
  const sig = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  assert.equal(verifyWebhookSignature(body, sig, secret), true);
  assert.equal(verifyWebhookSignature(body, "sha256=bad", secret), false);
  assert.equal(verifyWebhookSignature(body, "", secret), false);
});
