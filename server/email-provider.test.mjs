import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, isEmailConfigured, sendInviteEmail } from "./email-provider.mjs";

test("isEmailConfigured reports false without SMTP env credentials", () => {
  const savedHost = process.env.SMTP_HOST;
  const savedUser = process.env.SMTP_USER;
  const savedPass = process.env.SMTP_PASS;
  const savedFrom = process.env.SMTP_FROM;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_FROM;
  try {
    assert.equal(isEmailConfigured(), false);
  } finally {
    if (savedHost !== undefined) process.env.SMTP_HOST = savedHost;
    if (savedUser !== undefined) process.env.SMTP_USER = savedUser;
    if (savedPass !== undefined) process.env.SMTP_PASS = savedPass;
    if (savedFrom !== undefined) process.env.SMTP_FROM = savedFrom;
  }
});

test("sendInviteEmail reports not_configured honestly when SMTP is missing", async () => {
  const res = await sendInviteEmail({
    to: "staff@example.com",
    role: "trainer",
    gymName: "Black Demon Fitness",
    inviteUrl: "https://example.com/login?invite=abc123",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  assert.equal(res.sent, false);
  assert.equal(res.status, "not_configured");
});

test("escapeHtml neutralizes special characters", () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(escapeHtml("O'Reilly & Co"), "O&#39;Reilly &amp; Co");
});
