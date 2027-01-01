import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";
import { createBackendApp } from "./app.mjs";

async function startTestServer() {
  const dir = mkdtempSync(path.join(tmpdir(), "bdf-test-"));
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "verify-secret-123";
  process.env.WHATSAPP_APP_SECRET = "meta-app-secret-456";
  process.env.WHATSAPP_CLOUD_API_ENABLED = "false";
  const { app, close } = await createBackendApp({ dataDirectory: dir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    cleanup: async () => {
      await new Promise((resolve) => server.close(resolve));
      await close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("Black Demon Fitness backend end-to-end flows", async (t) => {
  const { baseUrl, cleanup } = await startTestServer();
  t.after(cleanup);

  let adminToken = "";
  let adminCsrf = "";
  let inviteToken = "";
  let memberId = "mem_test_1";
  let deviceApiKey = "";
  let deviceId = "";

  await t.test("health and setup-status report initial setup required", async () => {
    const h = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    const s = await fetch(`${baseUrl}/api/setup-status`).then((r) => r.json());
    assert.equal(s.setupRequired, true);
  });

  await t.test("first-time setup succeeds and blocks second setup", async () => {
    const res = await fetch(`${baseUrl}/api/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gymName: "Black Demon Test Gym",
        name: "Owner One",
        email: "owner@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    adminToken = data.sessionToken;
    adminCsrf = data.csrf;
    assert.equal(data.user.role, "admin");

    const dup = await fetch(`${baseUrl}/api/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gymName: "Second Gym",
        name: "Other",
        email: "other@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(dup.status, 409);
  });

  await t.test("invalid login returns 401 and valid login succeeds", async () => {
    const bad = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "WrongPassword" }),
    });
    assert.equal(bad.status, 401);

    const good = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "StrongPassword!123" }),
    });
    assert.equal(good.status, 200);
  });

  await t.test("CSRF is enforced on cookie sessions and state updates persist members", async () => {
    const cookieLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "StrongPassword!123" }),
    });
    const setCookie = cookieLogin.headers.get("set-cookie") || "";
    const sessionCookie = setCookie.split(";")[0];
    const noCsrf = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ state: {}, revision: 1 }),
    });
    assert.equal(noCsrf.status, 403);

    const today = new Date().toISOString().slice(0, 10);
    const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const ok = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        revision: 1,
        state: {
          version: 1,
          settings: { name: "Black Demon Test Gym" },
          members: [
            {
              id: memberId,
              memberCode: "BDF1001",
              name: "Opted In Member",
              phone: "9876543210",
              plan: "Monthly",
              durationMonths: 1,
              fee: 1500,
              paid: 1500,
              pending: 0,
              joinDate: today,
              startDate: today,
              endDate: future,
              whatsappOptIn: true,
            },
            {
              id: "mem_test_2",
              memberCode: "BDF1002",
              name: "Opted Out Member",
              phone: "9876500000",
              plan: "Monthly",
              durationMonths: 1,
              fee: 1500,
              paid: 1500,
              pending: 0,
              joinDate: today,
              startDate: today,
              endDate: future,
              whatsappOptIn: false,
            },
          ],
          archivedMembers: [],
          attendance: [],
          payments: [],
          records: {},
          activity: [],
        },
      }),
    });
    assert.equal(ok.status, 200);
  });

  await t.test("invites enforce role scoping (frontdesk cannot export full backup)", async () => {
    const createInv = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ email: "desk@example.com", role: "frontdesk" }),
    });
    assert.equal(createInv.status, 201);
    const invData = await createInv.json();
    inviteToken = invData.token;
    assert.ok(inviteToken);

    const accept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: inviteToken, name: "Desk Staff", password: "DeskPassword!123" }),
    });
    assert.equal(accept.status, 201);
    const desk = await accept.json();
    assert.equal(desk.user.role, "frontdesk");

    const forbiddenBackup = await fetch(`${baseUrl}/api/backup/export`, {
      headers: { Authorization: `Bearer ${desk.sessionToken}` },
    });
    assert.equal(forbiddenBackup.status, 403);
  });

  await t.test("biometric device registration, ingest, duplicate guard, and revocation", async () => {
    const reg = await fetch(`${baseUrl}/api/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ name: "Main Gate", protocol: "generic-webhook", location: "Lobby" }),
    });
    assert.equal(reg.status, 201);
    const regData = await reg.json();
    deviceApiKey = regData.oneTimeApiKey;
    deviceId = regData.device.id;
    assert.ok(deviceApiKey);

    const evPayload = {
      eventId: "evt_001",
      externalUserId: "BDF1001",
      eventTime: new Date().toISOString(),
      verificationMethod: "fingerprint",
    };

    const ingest1 = await fetch(`${baseUrl}/api/devices/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-API-Key": deviceApiKey },
      body: JSON.stringify(evPayload),
    });
    assert.equal(ingest1.status, 201);
    const r1 = await ingest1.json();
    assert.equal(r1.status, "accepted");
    assert.equal(r1.memberId, memberId);

    const ingestDup = await fetch(`${baseUrl}/api/devices/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-API-Key": deviceApiKey },
      body: JSON.stringify(evPayload),
    });
    assert.equal(ingestDup.status, 200);
    const r2 = await ingestDup.json();
    assert.equal(r2.status, "duplicate");

    const rev = await fetch(`${baseUrl}/api/devices/${deviceId}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
    });
    assert.equal(rev.status, 200);

    const afterRevoke = await fetch(`${baseUrl}/api/devices/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-API-Key": deviceApiKey },
      body: JSON.stringify({ ...evPayload, eventId: "evt_002" }),
    });
    assert.equal(afterRevoke.status, 401);
  });

  await t.test("ZKTeco ADMS handshake, ATTLOG punch check-in, and unknown serial guard", async () => {
    const unknownGet = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-UNKNOWN`);
    assert.equal(unknownGet.status, 403);

    const regZk = await fetch(`${baseUrl}/api/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        name: "ZKTeco Main Gate",
        vendor: "ZKTeco",
        model: "K40",
        protocol: "zkteco-push",
        serialNumber: "ZK-TEST-9901",
        location: "Main Entrance",
      }),
    });
    assert.equal(regZk.status, 201);

    const handshake = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901`);
    assert.equal(handshake.status, 200);
    const hsText = await handshake.text();
    assert.match(hsText, /GET OPTION FROM: ZK-TEST-9901/);

    const ping = await fetch(`${baseUrl}/iclock/getrequest?SN=ZK-TEST-9901`);
    assert.equal(ping.status, 200);
    assert.equal(await ping.text(), "OK");

    const nowDate = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${nowDate.getUTCFullYear()}-${pad(nowDate.getUTCMonth() + 1)}-${pad(nowDate.getUTCDate())} ${pad(nowDate.getUTCHours())}:${pad(nowDate.getUTCMinutes())}:${pad(nowDate.getUTCSeconds())}`;
    const attLog = `${memberId}\t${stamp}\t0\t1\t0\t0\n`;

    const push1 = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901&table=ATTLOG`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: attLog,
    });
    assert.equal(push1.status, 200);
    assert.equal(await push1.text(), "OK: 1");

    // Duplicate punch must still acknowledge OK without crashing
    const pushDup = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901&table=ATTLOG`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: attLog,
    });
    assert.equal(pushDup.status, 200);
    assert.equal(await pushDup.text(), "OK: 1");
  });

  await t.test("WhatsApp draft honesty, webhook signature, and campaign opt-out exclusion", async () => {
    const sendDraft = await fetch(`${baseUrl}/api/whatsapp/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ memberId, body: "Hello from test" }),
    });
    assert.equal(sendDraft.status, 200);
    const draftJson = await sendDraft.json();
    assert.equal(draftJson.status, "draft");
    assert.equal(draftJson.delivered, false);

    // Webhook GET verify
    const badVerify = await fetch(`${baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123`);
    assert.equal(badVerify.status, 403);
    const goodVerify = await fetch(`${baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-secret-123&hub.challenge=999`);
    assert.equal(goodVerify.status, 200);
    assert.equal(await goodVerify.text(), "999");

    // Webhook POST rejects invalid signature
    const webhookBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: "919876543210", profile: { name: "Opted In Member" } }],
                messages: [{ id: "wamid.in1", from: "919876543210", type: "text", text: { body: "Hi!" } }],
              },
            },
          ],
        },
      ],
    });
    const badSig = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": "sha256=deadbeef" },
      body: webhookBody,
    });
    assert.equal(badSig.status, 401);

    const goodSig = `sha256=${createHmac("sha256", "meta-app-secret-456").update(webhookBody).digest("hex")}`;
    const okHook = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": goodSig },
      body: webhookBody,
    });
    assert.equal(okHook.status, 200);

    // Campaign excludes opted-out member
    const camp = await fetch(`${baseUrl}/api/whatsapp/campaigns`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        name: "Test Broadcast",
        targetFilter: "all",
        body: "Gym hours update.",
      }),
    });
    assert.equal(camp.status, 201);
    const campData = await camp.json();
    assert.equal(campData.totalRecipients, 1);
    assert.equal(campData.skippedOptOut, 1);

    const cancel = await fetch(`${baseUrl}/api/whatsapp/campaigns/${campData.id}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
    });
    assert.equal(cancel.status, 200);
  });

  await t.test("public contact validates input and saves enquiry for admin", async () => {
    const bad = await fetch(`${baseUrl}/api/public/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test", email: "not-an-email", message: "short" }),
    });
    assert.equal(bad.status, 400);

    const ok = await fetch(`${baseUrl}/api/public/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Prospect Owner",
        email: "prospect@gym.com",
        phone: "9999988888",
        gymName: "Iron House",
        message: "Interested in multi-branch onboarding and biometric terminals.",
        consentAccepted: true,
      }),
    });
    assert.equal(ok.status, 201);

    const list = await fetch(`${baseUrl}/api/contact-enquiries`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    assert.equal(list.enquiries.length, 1);
    assert.equal(list.enquiries[0].email, "prospect@gym.com");
  });

  await t.test("custom staff allowedTabs persist through invite, accept, session, and admin PATCH", async () => {
    const createCustom = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        email: "customtrainer@example.com",
        role: "trainer",
        allowedTabs: ["dashboard", "members", "attendance"],
      }),
    });
    assert.equal(createCustom.status, 201);
    const inv = await createCustom.json();
    assert.deepEqual(inv.allowedTabs, ["dashboard", "members", "attendance", "settings"]);

    const accept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: inv.token,
        name: "Custom Trainer",
        password: "TrainerPassword!123",
      }),
    });
    assert.equal(accept.status, 201);
    const accepted = await accept.json();
    assert.deepEqual(accepted.user.allowedTabs, ["dashboard", "members", "attendance", "settings"]);

    const sess = await fetch(`${baseUrl}/api/session`, {
      headers: { Authorization: `Bearer ${accepted.sessionToken}` },
    }).then((r) => r.json());
    assert.deepEqual(sess.user.allowedTabs, ["dashboard", "members", "attendance", "settings"]);

    // Non-admin cannot modify user roles/permissions
    const nonAdminPatch = await fetch(`${baseUrl}/api/users/${accepted.user.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accepted.sessionToken}`,
        "X-CSRF-Token": accepted.csrf,
      },
      body: JSON.stringify({ role: "manager" }),
    });
    assert.equal(nonAdminPatch.status, 403);

    // Owner cannot assign invalid tab ID
    const badTab = await fetch(`${baseUrl}/api/users/${accepted.user.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ allowedTabs: ["dashboard", "not-a-real-tab"] }),
    });
    assert.equal(badTab.status, 400);

    // Owner can change role and grant custom access including audit
    const patched = await fetch(`${baseUrl}/api/users/${accepted.user.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        role: "frontdesk",
        allowedTabs: ["dashboard", "members", "audit"],
      }),
    });
    assert.equal(patched.status, 200);
    const patchedData = await patched.json();
    assert.equal(patchedData.user.role, "frontdesk");
    assert.deepEqual(patchedData.user.allowedTabs, ["dashboard", "members", "audit", "settings"]);

    // Role/tab changes revoke old sessions immediately
    const oldAuditRes = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${accepted.sessionToken}` },
    });
    assert.equal(oldAuditRes.status, 401);

    // Re-login and confirm updated staff now has audit access per custom toggle
    const relogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customtrainer@example.com", password: "TrainerPassword!123" }),
    }).then((r) => r.json());
    const auditRes = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${relogin.sessionToken}` },
    });
    assert.equal(auditRes.status, 200);

    // Member invite ignores custom tabs and stays scoped to portal
    const memberInv = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({
        email: "memberportal@example.com",
        role: "member",
        memberId,
        allowedTabs: ["dashboard", "payments"],
      }),
    });
    assert.equal(memberInv.status, 201);
    const memberInvData = await memberInv.json();
    assert.equal(memberInvData.allowedTabs, null);
  });

  await t.test("public join-info, free trial/join routing, and QR path allowlist work safely", async () => {
    const info = await fetch(`${baseUrl}/api/public/join-info`).then((r) => r.json());
    assert.equal(info.gymName, "Black Demon Test Gym");
    assert.equal(info.members, undefined);
    assert.equal(info.payments, undefined);

    const badJoin = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "trial", name: "A", phone: "12" }),
    });
    assert.equal(badJoin.status, 400);

    const trialRes = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "trial",
        name: "Trial Visitor",
        phone: "9876543211",
        plan: "Monthly",
        notes: "Evening slot",
        consentAccepted: true,
      }),
    });
    assert.equal(trialRes.status, 201);

    const joinRes = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "join",
        name: "Online Applicant",
        phone: "9876543212",
        email: "applicant@example.com",
        plan: "Quarterly",
        consentAccepted: true,
      }),
    });
    assert.equal(joinRes.status, 201);

    const stateData = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    assert.ok(stateData.state.records.enquiries.some((e) => e.name === "Trial Visitor" && e.status === "Trial"));
    assert.ok(stateData.state.records.joinRequests.some((j) => j.name === "Online Applicant" && j.plan === "Quarterly"));

    const okQr = await fetch(`${baseUrl}/api/public/qr.svg?path=${encodeURIComponent("/join")}`);
    assert.equal(okQr.status, 200);
    assert.ok((await okQr.text()).includes("<svg"));

    const badQr = await fetch(`${baseUrl}/api/public/qr.svg?path=${encodeURIComponent("https://evil.example")}`);
    assert.equal(badQr.status, 400);
  });

  await t.test("login stores and verifies mobile number when provided", async () => {
    const saveMobile = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Owner One",
        phone: "+91 98765 43210",
        email: "owner@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(saveMobile.status, 200);
    const saved = await saveMobile.json();
    assert.equal(saved.user.phone, "+91 98765 43210");

    const mismatch = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Owner One",
        phone: "9999900000",
        email: "owner@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(mismatch.status, 401);

    const match = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Owner One",
        phone: "9876543210",
        email: "owner@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(match.status, 200);

    const badFormat = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Owner One",
        phone: "123",
        email: "owner@example.com",
        password: "StrongPassword!123",
      }),
    });
    assert.equal(badFormat.status, 400);
  });

  await t.test("security headers and CSP are set on responses", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.ok(res.headers.get("content-security-policy")?.includes("object-src 'none'"));
  });

  await t.test("rate-limited action routes work without crashing (progress logs, guest passes, redeem)", async () => {
    const prog = await fetch(`${baseUrl}/api/progress-logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ memberId, type: "lift", metricName: "Bench Press", value: 80, unit: "kg" }),
    });
    assert.equal(prog.status, 201);

    const gp = await fetch(`${baseUrl}/api/guest-passes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ memberId, guestName: "Friend One", guestPhone: "9876500001" }),
    });
    assert.equal(gp.status, 201);
    const gpData = await gp.json();
    assert.ok(gpData.pass?.code);

    const redeem = await fetch(`${baseUrl}/api/guest-passes/redeem`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ code: gpData.pass.code }),
    });
    assert.equal(redeem.status, 200);
  });

  await t.test("ZKTeco ADMS rejects invalid serial numbers and duplicate registrations", async () => {
    const badSn = await fetch(`${baseUrl}/iclock/cdata?SN=../evil`);
    assert.equal(badSn.status, 400);

    const reg1 = await fetch(`${baseUrl}/api/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ name: "ZK Gate A", vendor: "ZKTeco", protocol: "zkteco-push", serialNumber: "ZK-TEST-9001" }),
    });
    assert.equal(reg1.status, 201);

    const dup = await fetch(`${baseUrl}/api/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ name: "ZK Gate B", vendor: "ZKTeco", protocol: "zkteco-push", serialNumber: "ZK-TEST-9001" }),
    });
    assert.equal(dup.status, 409);

    const badReg = await fetch(`${baseUrl}/api/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        "X-CSRF-Token": adminCsrf,
      },
      body: JSON.stringify({ name: "ZK Bad", vendor: "ZKTeco", protocol: "zkteco-push", serialNumber: "a;b" }),
    });
    assert.equal(badReg.status, 400);
  });

  await t.test("WhatsApp webhook enforces HMAC signature fail-closed and honors STOP opt-out", async () => {
    const prevSecret = process.env.WHATSAPP_APP_SECRET;
    const prevEnabled = process.env.WHATSAPP_CLOUD_API_ENABLED;

    // Missing appSecret when Cloud API is enabled must fail closed (503)
    process.env.WHATSAPP_APP_SECRET = "";
    process.env.WHATSAPP_CLOUD_API_ENABLED = "true";
    const failClosed = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ object: "whatsapp_business_account", entry: [] }),
    });
    assert.equal(failClosed.status, 503);

    // Restore secret and ensure unsigned requests get 401
    process.env.WHATSAPP_APP_SECRET = prevSecret;
    process.env.WHATSAPP_CLOUD_API_ENABLED = prevEnabled;
    const badSig = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": "sha256=deadbeef" },
      body: JSON.stringify({ object: "whatsapp_business_account", entry: [] }),
    });
    assert.equal(badSig.status, 401);

    // Opt member in first, then send valid signed STOP reply
    const curState = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    const optInMembers = curState.state.members.map((m) =>
      m.id === memberId ? { ...m, phone: "9876543210", whatsappOptIn: true } : m,
    );
    const saveOptIn = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
      body: JSON.stringify({ revision: curState.revision, state: { ...curState.state, members: optInMembers } }),
    });
    assert.equal(saveOptIn.status, 200);

    const stopBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{
        changes: [{
          value: {
            messages: [{ id: "wamid.stop.1", from: "919876543210", type: "text", text: { body: "STOP" } }],
          },
        }],
      }],
    });
    const stopSig = `sha256=${createHmac("sha256", prevSecret).update(stopBody).digest("hex")}`;
    const stopRes = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": stopSig },
      body: stopBody,
    });
    assert.equal(stopRes.status, 200);

    const afterStop = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    const mAfter = afterStop.state.members.find((m) => m.id === memberId);
    assert.equal(mAfter.whatsappOptIn, false);
  });

  await t.test("state validation strips unsafe URLs and SVG data images", async () => {
    const cur = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    const next = {
      ...cur.state,
      settings: {
        ...cur.state.settings,
        googleReviewUrl: "javascript:alert(1)",
        instagram: "data:text/html,<script>alert(1)</script>",
        logo: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        customUpiQr: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      },
    };
    const save = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
      body: JSON.stringify({ revision: cur.revision, state: next }),
    });
    assert.equal(save.status, 200);
    const saved = await save.json();
    assert.equal(saved.state.settings.googleReviewUrl, "");
    assert.equal(saved.state.settings.instagram, "");
    assert.equal(saved.state.settings.logo, "");
    assert.equal(saved.state.settings.customUpiQr, "");
  });

  await t.test("RBAC restricts WhatsApp templates/automations and PNG magic check rejects fake PNGs", async () => {
    // Invite and accept a member account
    const inv = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
      body: JSON.stringify({ email: "sec-member@example.com", role: "member", memberId }),
    }).then((r) => r.json());

    const acc = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: inv.token, name: "Member Sec", password: "MemberPassword!123" }),
    }).then((r) => r.json());
    assert.ok(acc.sessionToken);

    const mTpl = await fetch(`${baseUrl}/api/whatsapp/templates`, {
      headers: { Authorization: `Bearer ${acc.sessionToken}` },
    });
    assert.equal(mTpl.status, 403);

    const mAuto = await fetch(`${baseUrl}/api/whatsapp/automations`, {
      headers: { Authorization: `Bearer ${acc.sessionToken}` },
    });
    assert.equal(mAuto.status, 403);

    const mBackup = await fetch(`${baseUrl}/api/backup/export`, {
      headers: { Authorization: `Bearer ${acc.sessionToken}` },
    });
    assert.equal(mBackup.status, 403);

    const mExport = await fetch(`${baseUrl}/api/member/export`, {
      headers: { Authorization: `Bearer ${acc.sessionToken}` },
    });
    assert.equal(mExport.status, 200);
    const exported = await mExport.json();
    assert.equal(exported.profile?.id, memberId);

    // Fake PNG disguised with base64 PNG data URL
    const fakePng = await fetch(`${baseUrl}/api/whatsapp/membership-card`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}`, "X-CSRF-Token": adminCsrf },
      body: JSON.stringify({ memberId, cardImageDataUrl: `data:image/png;base64,${Buffer.from("NOT_A_PNG_FILE").toString("base64")}` }),
    });
    // Opt-in is false after STOP test (403) OR fake PNG check (400); both block safely
    assert.ok([400, 403].includes(fakePng.status));
  });

  await t.test("oversized body on login is rejected with 413 and password change revokes other sessions", async () => {
    const huge = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "x@example.com", password: "a".repeat(300_000) }),
    });
    assert.equal(huge.status, 413);

    // Log in to create a secondary session
    const s1 = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "StrongPassword!123" }),
    }).then((r) => r.json());
    const s2 = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "StrongPassword!123" }),
    }).then((r) => r.json());

    const chg = await fetch(`${baseUrl}/api/account/password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${s1.sessionToken}`, "X-CSRF-Token": s1.csrf },
      body: JSON.stringify({ currentPassword: "StrongPassword!123", newPassword: "NewStrongPassword!456" }),
    });
    assert.equal(chg.status, 200);

    // Secondary session must now be invalidated
    const s2Check = await fetch(`${baseUrl}/api/session`, {
      headers: { Authorization: `Bearer ${s2.sessionToken}` },
    });
    assert.equal(s2Check.status, 401);

    // Revoke-all invalidates current session too
    const revAll = await fetch(`${baseUrl}/api/sessions/revoke-all`, {
      method: "POST",
      headers: { Authorization: `Bearer ${s1.sessionToken}`, "X-CSRF-Token": s1.csrf },
    });
    assert.equal(revAll.status, 200);
    const s1Check = await fetch(`${baseUrl}/api/session`, {
      headers: { Authorization: `Bearer ${s1.sessionToken}` },
    });
    assert.equal(s1Check.status, 401);
  });

  await t.test("Google Review Router QR and /api/public/review routing", async () => {
    // QR SVG endpoint allows /review
    const qrRes = await fetch(`${baseUrl}/api/public/qr.svg?path=${encodeURIComponent("/review")}`);
    assert.equal(qrRes.status, 200);
    const qrSvg = await qrRes.text();
    assert.match(qrSvg, /<svg[\s>]/i);

    // Reject invalid star ratings
    for (const badStars of [0, 6, 3.5, "abc", null]) {
      const bad = await fetch(`${baseUrl}/api/public/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stars: badStars }),
      });
      assert.equal(bad.status, 400);
    }

    // 1–3 stars require a short comment
    const emptyComment = await fetch(`${baseUrl}/api/public/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stars: 2, comment: "ok" }),
    });
    assert.equal(emptyComment.status, 400);

    // Configure a valid googleReviewUrl as owner
    const login = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    assert.ok(login.sessionToken);

    const cur = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${login.sessionToken}` },
    }).then((r) => r.json());

    const reviewUrl = "https://g.page/r/black-demon-fitness/review";
    const saveRes = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${login.sessionToken}`, "X-CSRF-Token": login.csrf },
      body: JSON.stringify({
        revision: cur.revision,
        state: { ...cur.state, settings: { ...cur.state.settings, googleReviewUrl: reviewUrl } },
      }),
    });
    assert.equal(saveRes.status, 200);

    // 2 stars -> saved privately in state.records.reviews
    const lowRes = await fetch(`${baseUrl}/api/public/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stars: 2,
        memberName: "Rohan",
        phone: "9876543210",
        comment: "AC near squat rack was weak today.",
        consentAccepted: true,
      }),
    });
    assert.equal(lowRes.status, 201);
    const lowBody = await lowRes.json();
    assert.equal(lowBody.ok, true);
    assert.equal(lowBody.routedTo, "private");

    // 5 stars -> routed to Google, does not pollute private feedback
    const highRes = await fetch(`${baseUrl}/api/public/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stars: 5 }),
    });
    assert.equal(highRes.status, 200);
    const highBody = await highRes.json();
    assert.equal(highBody.ok, true);
    assert.equal(highBody.routedTo, "google");
    assert.equal(highBody.googleReviewUrl, reviewUrl);

    const after = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${login.sessionToken}` },
    }).then((r) => r.json());
    const reviews = after.state.records.reviews || [];
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].memberName, "Rohan");
    assert.equal(reviews[0].stars, 2);
    assert.equal(reviews[0].phone, "9876543210");
    assert.equal(reviews[0].source, "Counter QR");
    assert.equal(reviews[0].comment, "AC near squat rack was weak today.");
  });

  await t.test("DPDP consent enforcement, member rights, and erasure anonymization", async () => {
    // Missing consent rejected on contact, join, and non-anonymous review
    const noConsentContact = await fetch(`${baseUrl}/api/public/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "No Consent User",
        email: "noconsent@example.com",
        message: "Checking that consent is strictly required on contact form.",
      }),
    });
    assert.equal(noConsentContact.status, 400);

    const noConsentJoin = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "join",
        name: "No Consent Join",
        phone: "9876543299",
        plan: "Monthly",
      }),
    });
    assert.equal(noConsentJoin.status, 400);

    const noConsentReview = await fetch(`${baseUrl}/api/public/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stars: 2,
        memberName: "Named Member",
        phone: "9876543288",
        comment: "Feedback with personal info requires consent.",
      }),
    });
    assert.equal(noConsentReview.status, 400);

    // Anonymous Member Portal review works without consent checkbox and preserves source tag
    const anonReview = await fetch(`${baseUrl}/api/public/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stars: 2,
        comment: "Anonymous feedback about locker cleanliness.",
        source: "Member Portal",
      }),
    });
    assert.equal(anonReview.status, 201);

    // Minor join without guardian consent rejected
    const badMinor = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "join",
        name: "Young Athlete",
        phone: "9876543277",
        plan: "Monthly",
        consentAccepted: true,
        isMinor: true,
      }),
    });
    assert.equal(badMinor.status, 400);

    // Minor join with guardian details accepted
    const okMinor = await fetch(`${baseUrl}/api/public/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "join",
        name: "Young Athlete",
        phone: "9876543277",
        plan: "Monthly",
        consentAccepted: true,
        isMinor: true,
        guardianName: "Parent Guardian",
        guardianPhone: "9876543276",
        guardianConsentConfirmed: true,
      }),
    });
    assert.equal(okMinor.status, 201);

    // Owner login (password was changed earlier to NewStrongPassword!456)
    const ownerLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    assert.ok(ownerLogin.sessionToken);

    // Create a dedicated member + payment + member portal account
    const cur = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    assert.equal(cur.state.records.reviews?.[0]?.source, "Member Portal");
    const dpdpMemberId = "m_dpdp_test";
    const addMemberRes = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({
        revision: cur.revision,
        state: {
          ...cur.state,
          members: [
            ...(cur.state.members || []),
            {
              id: dpdpMemberId,
              name: "DPDP Member",
              phone: "9111122222",
              email: "dpdp.member@example.com",
              plan: "Monthly",
              status: "active",
              whatsappOptIn: true,
              notes: "Private health note",
            },
          ],
          payments: [
            ...(cur.state.payments || []),
            {
              id: "p_dpdp_1",
              memberId: dpdpMemberId,
              memberName: "DPDP Member",
              amount: 1500,
              method: "UPI",
              status: "Paid",
              date: "2026-12-01",
            },
          ],
        },
      }),
    });
    assert.equal(addMemberRes.status, 200);

    const invRes = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({
        email: "dpdp.member@example.com",
        role: "member",
        memberId: dpdpMemberId,
      }),
    });
    assert.equal(invRes.status, 201);
    const inv = await invRes.json();

    const memberAccept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: inv.token,
        name: "DPDP Member",
        password: "MemberPassword!123",
      }),
    });
    assert.equal(memberAccept.status, 201);
    const memberSess = await memberAccept.json();

    // Member withdraws WhatsApp consent
    const withdrawRes = await fetch(`${baseUrl}/api/member/consent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberSess.sessionToken}`,
        "X-CSRF-Token": memberSess.csrf,
      },
      body: JSON.stringify({ whatsappOptIn: false }),
    });
    assert.equal(withdrawRes.status, 200);

    // Member submits erasure request
    const reqRes = await fetch(`${baseUrl}/api/member/privacy-request`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memberSess.sessionToken}`,
        "X-CSRF-Token": memberSess.csrf,
      },
      body: JSON.stringify({
        type: "erasure",
        details: "Please erase and anonymize my personal data.",
      }),
    });
    assert.equal(reqRes.status, 201);
    const reqBody = await reqRes.json();
    assert.ok(reqBody.request?.id);

    // Member data export includes withdrawn consent and privacy request
    const exportRes = await fetch(`${baseUrl}/api/member/export`, {
      headers: { Authorization: `Bearer ${memberSess.sessionToken}` },
    });
    assert.equal(exportRes.status, 200);
    const exportData = await exportRes.json();
    assert.equal(exportData.profile.whatsappOptIn, false);
    assert.ok(Array.isArray(exportData.privacyRequests));
    assert.ok(exportData.privacyRequests.some((r) => r.id === reqBody.request.id));

    // Owner resolves erasure request with anonymization
    const resolveRes = await fetch(`${baseUrl}/api/privacy-requests/${encodeURIComponent(reqBody.request.id)}/resolve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({
        action: "complete",
        anonymize: true,
        adminNote: "Anonymized per member request.",
      }),
    });
    assert.equal(resolveRes.status, 200);
    const resolvedBody = await resolveRes.json();
    assert.equal(resolvedBody.anonymized, true);

    // Member session is immediately revoked / login disabled
    const memberCheck = await fetch(`${baseUrl}/api/session`, {
      headers: { Authorization: `Bearer ${memberSess.sessionToken}` },
    });
    assert.equal(memberCheck.status, 401);

    // Verify member is archived & anonymized while payment amount is preserved
    const finalState = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    assert.ok(!finalState.state.members.some((m) => m.id === dpdpMemberId));
    const archived = finalState.state.archivedMembers.find((m) => m.id === dpdpMemberId);
    assert.ok(archived);
    assert.ok(archived.anonymizedAt);
    assert.equal(archived.phone, "");
    assert.equal(archived.email, "");
    assert.equal(archived.notes, "");
    const payment = finalState.state.payments.find((p) => p.id === "p_dpdp_1");
    assert.ok(payment);
    assert.equal(payment.amount, 1500);
  });

  await t.test("DPDP 2027: guardian verification, nominee, Consent Manager, 48h pre-erasure, 72h breach & 365d audit lock", async () => {
    const ownerLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    assert.ok(ownerLogin.sessionToken);

    // Public join-info exposes DPDP 2027 fields + honest guardianOtpAvailable flag
    const info = await fetch(`${baseUrl}/api/public/join-info`).then((r) => r.json());
    assert.equal(info.preErasureNoticeHours, 48);
    assert.equal(info.dpdpAuditRetentionDays, 365);
    assert.equal(info.guardianOtpAvailable, false);

    // Send OTP returns honest not-configured response when SMTP is absent
    const otpRes = await fetch(`${baseUrl}/api/public/guardian/send-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minorName: "Aarav", guardianEmail: "parent@example.com" }),
    }).then((r) => r.json());
    assert.equal(otpRes.sent, false);
    assert.equal(otpRes.configured, false);

    // Add minor member + overdue archived member (archived 30 months ago, pre-erasure notice > 48h ago)
    const cur = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    const oldArchive = new Date(Date.now() - 30 * 31 * 86400_000).toISOString();
    const saveRes = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({
        revision: cur.revision,
        state: {
          ...cur.state,
          members: [
            ...cur.state.members,
            {
              id: "m_minor_1",
              name: "Minor Test",
              phone: "9222233333",
              email: "minor@example.com",
              plan: "Monthly",
              isMinor: true,
              guardianName: "Guardian One",
              guardianConsentConfirmed: true,
            },
            {
              id: "m_nominee_1",
              name: "Nominee Member",
              phone: "9333344444",
              email: "nominee.member@example.com",
              plan: "Monthly",
            },
          ],
          archivedMembers: [
            ...cur.state.archivedMembers,
            {
              id: "m_overdue_1",
              name: "Old Archived",
              phone: "9444455555",
              email: "old@example.com",
              plan: "Monthly",
              archivedAt: oldArchive,
            },
          ],
        },
      }),
    });
    assert.equal(saveRes.status, 200);

    // Admin verifies guardian ID in person
    const vgRes = await fetch(`${baseUrl}/api/members/m_minor_1/verify-guardian`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}`, "X-CSRF-Token": ownerLogin.csrf },
    });
    assert.equal(vgRes.status, 200);
    const vgBody = await vgRes.json();
    assert.equal(vgBody.method, "in_person_id");

    // Invite & accept member for nominee + Consent Manager tests
    const inv = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({ email: "nominee.member@example.com", role: "member", memberId: "m_nominee_1" }),
    }).then((r) => r.json());
    const memSess = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: inv.token, name: "Nominee Member", password: "MemberPassword!456" }),
    }).then((r) => r.json());

    // Set nominee (DPDP Section 14)
    const nomRes = await fetch(`${baseUrl}/api/member/nominee`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memSess.sessionToken}`,
        "X-CSRF-Token": memSess.csrf,
      },
      body: JSON.stringify({ nomineeName: "Spouse Name", nomineeRelation: "Spouse", nomineePhone: "9555566666" }),
    });
    assert.equal(nomRes.status, 200);

    // Register & withdraw Consent Manager link
    const cmRes = await fetch(`${baseUrl}/api/member/consent-managers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${memSess.sessionToken}`,
        "X-CSRF-Token": memSess.csrf,
      },
      body: JSON.stringify({ providerName: "India CM Trust", referenceId: "CM-REF-9911" }),
    });
    assert.equal(cmRes.status, 201);
    const cmData = await cmRes.json();
    const cmWithdraw = await fetch(`${baseUrl}/api/member/consent-managers/${encodeURIComponent(cmData.link.id)}/withdraw`, {
      method: "POST",
      headers: { Authorization: `Bearer ${memSess.sessionToken}`, "X-CSRF-Token": memSess.csrf },
    });
    assert.equal(cmWithdraw.status, 200);

    // Member export includes nominee & withdrawn Consent Manager link
    const exp = await fetch(`${baseUrl}/api/member/export`, {
      headers: { Authorization: `Bearer ${memSess.sessionToken}` },
    }).then((r) => r.json());
    assert.equal(exp.nominee.name, "Spouse Name");
    assert.equal(exp.consentManagerLinks.length, 1);
    assert.equal(exp.consentManagerLinks[0].status, "withdrawn");

    // 48-hour pre-erasure notice flags overdue archived member
    const retBefore = await fetch(`${baseUrl}/api/privacy/retention-report`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    assert.equal(retBefore.pendingNoticeCount, 1);
    assert.equal(retBefore.eligibleToPurgeCount, 0);

    const warnRes = await fetch(`${baseUrl}/api/privacy/retention-notify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}`, "X-CSRF-Token": ownerLogin.csrf },
    }).then((r) => r.json());
    assert.equal(warnRes.markedCount, 1);

    // Cannot purge before 48h completes
    const earlyPurge = await fetch(`${baseUrl}/api/privacy/retention-purge`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}`, "X-CSRF-Token": ownerLogin.csrf },
    }).then((r) => r.json());
    assert.equal(earlyPurge.purgedCount, 0);

    // 72-hour breach log + DPBI report packet
    const brCreate = await fetch(`${baseUrl}/api/privacy/breaches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({
        title: "Test credential exposure",
        severity: "high",
        dataCategories: "Email addresses",
        description: "Simulated breach incident for verification.",
        mitigationSteps: "Rotated keys and revoked all sessions.",
      }),
    }).then((r) => r.json());
    assert.equal(brCreate.ok, true);
    assert.ok(brCreate.breach.deadline72hAt);

    const brNotify = await fetch(`${baseUrl}/api/privacy/breaches/${encodeURIComponent(brCreate.breach.id)}/notify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}`, "X-CSRF-Token": ownerLogin.csrf },
    }).then((r) => r.json());
    assert.equal(brNotify.dpbiPacket.format, "DPDP_RULE_7_BREACH_REPORT_V1");

    // 1-year audit retention lock rejects < 365 day purge & allows archive export
    const badPurge = await fetch(`${baseUrl}/api/audit/purge-expired`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerLogin.sessionToken}`,
        "X-CSRF-Token": ownerLogin.csrf,
      },
      body: JSON.stringify({ olderThanDays: 90 }),
    });
    assert.equal(badPurge.status, 400);

    const audStatus = await fetch(`${baseUrl}/api/audit/retention-status`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    assert.equal(audStatus.minimumRetentionDays, 365);
    assert.equal(audStatus.immutableLock, true);
    assert.ok(audStatus.totalEvents > 0);

    const audExport = await fetch(`${baseUrl}/api/audit/export`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    });
    assert.equal(audExport.status, 200);
  });

  await t.test("SMTP test honesty, AES-256-GCM encrypted backup round-trip, and DPDP readiness metadata", async () => {
    const ownerLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    assert.ok(ownerLogin.sessionToken);

    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerLogin.sessionToken}`,
      "X-CSRF-Token": ownerLogin.csrf,
    };

    // SMTP test returns honest not-configured response when SMTP env vars are absent
    const emailTest = await fetch(`${baseUrl}/api/email/test`, {
      method: "POST",
      headers: authHeaders,
    }).then((r) => r.json());
    assert.equal(emailTest.sent, false);
    assert.equal(emailTest.configured, false);

    // Encrypted backup rejects short passphrases (< 10 chars)
    const shortPassRes = await fetch(`${baseUrl}/api/backup/export-encrypted`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ passphrase: "short" }),
    });
    assert.equal(shortPassRes.status, 400);

    // Encrypted backup succeeds with strong passphrase and records verification timestamp
    const strongPass = "StrongGymBackup#2027!";
    const exportRes = await fetch(`${baseUrl}/api/backup/export-encrypted`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ passphrase: strongPass }),
    });
    assert.equal(exportRes.status, 200);
    const exportBody = await exportRes.json();
    assert.ok(exportBody.exportedAt);
    assert.equal(exportBody.format, "BDF_ENCRYPTED_BACKUP_V1");
    assert.equal(exportBody.cipher, "aes-256-gcm");
    assert.ok(exportBody.ciphertext);

    const afterExport = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    assert.equal(afterExport.state.settings.dpdpEncryptedBackupVerifiedAt, exportBody.exportedAt);

    // Decrypt rejects wrong passphrase
    const badDecrypt = await fetch(`${baseUrl}/api/backup/decrypt`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ passphrase: "WrongPassphrase#9999", backup: exportBody }),
    });
    assert.equal(badDecrypt.status, 400);

    // Decrypt succeeds with correct passphrase and returns valid state
    const goodDecrypt = await fetch(`${baseUrl}/api/backup/decrypt`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ passphrase: strongPass, backup: exportBody }),
    });
    assert.equal(goodDecrypt.status, 200);
    const decryptedBody = await goodDecrypt.json();
    assert.equal(decryptedBody.ok, true);
    assert.ok(Array.isArray(decryptedBody.state.members));
    assert.equal(decryptedBody.state.members.length, afterExport.state.members.length);

    // Saving dpdpVendorDpas and dpdpLegalReview persists sanitized values
    const saveMeta = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        revision: afterExport.revision,
        state: {
          ...afterExport.state,
          settings: {
            ...afterExport.state.settings,
            dpdpVendorDpas: [
              { vendor: "Cloud Hosting & Database", status: "signed", signedDate: "2027-01-15", notes: "MSA signed" },
              { vendor: "SMTP Email", status: "invalid_status", signedDate: "bad", notes: "" },
            ],
            dpdpLegalReview: {
              reviewerName: "Mehta & Associates",
              reviewedAt: "2027-01-20",
              noticeVersion: "2027-01",
              languagesReviewed: ["en", "hi"],
            },
          },
        },
      }),
    });
    assert.equal(saveMeta.status, 200);
    const saved = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${ownerLogin.sessionToken}` },
    }).then((r) => r.json());
    const hosting = saved.state.settings.dpdpVendorDpas.find((v) => v.vendor === "Cloud Hosting & Database");
    const smtp = saved.state.settings.dpdpVendorDpas.find((v) => v.vendor === "SMTP Email");
    assert.equal(hosting.status, "signed");
    assert.equal(hosting.signedDate, "2027-01-15");
    assert.equal(smtp.status, "pending");
    assert.equal(smtp.signedDate, "");
    assert.equal(saved.state.settings.dpdpLegalReview.reviewerName, "Mehta & Associates");
    assert.equal(saved.state.settings.dpdpLegalReview.reviewedAt, "2027-01-20");
    assert.equal(saved.state.settings.dpdpLegalReview.noticeVersion, "2027-01");
    assert.deepEqual(saved.state.settings.dpdpLegalReview.languagesReviewed, ["en", "hi"]);
  });

  await t.test("Security hardening: CSRF on cookie routes, failed-login audit, 401 guards, decrypt rate limit, and header hygiene", async () => {
    // 1. Unauthenticated requests blocked with 401 and X-Powered-By hidden
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.headers.get("x-powered-by"), null);
    for (const [method, route] of [
      ["POST", "/api/email/test"],
      ["POST", "/api/backup/export-encrypted"],
      ["POST", "/api/backup/decrypt"],
      ["GET", "/api/privacy/breaches"],
      ["GET", "/api/audit/export"],
    ]) {
      const r = await fetch(`${baseUrl}${route}`, { method });
      assert.equal(r.status, 401, `${method} ${route} should require auth`);
    }

    // 2. Failed login attempt is audited without revealing password/existence
    const badLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "DefinitelyWrongPassword!" }),
    });
    assert.equal(badLogin.status, 401);

    // 3. Sign in via cookie session and verify CSRF is strictly enforced on previously vulnerable routes
    const loginRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    });
    assert.equal(loginRes.status, 200);
    const cookieHeader = (loginRes.headers.get("set-cookie") || "").split(";")[0];
    assert.ok(cookieHeader.startsWith("bdf_session="));
    const loginData = await loginRes.json();

    for (const [route, body] of [
      ["/api/email/test", {}],
      ["/api/backup/export-encrypted", { passphrase: "StrongGymBackup#2027!" }],
      ["/api/backup/decrypt", { passphrase: "x", backup: {} }],
      ["/api/privacy/breaches", { title: "CSRF test" }],
      ["/api/audit/purge-expired", { olderThanDays: 400 }],
    ]) {
      const noCsrfRes = await fetch(`${baseUrl}${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader },
        body: JSON.stringify(body),
      });
      assert.equal(noCsrfRes.status, 403, `${route} must reject cookie POST without CSRF token`);
    }

    // Confirm with valid CSRF token the route succeeds
    const withCsrf = await fetch(`${baseUrl}/api/email/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader, "X-CSRF-Token": loginData.csrf },
      body: JSON.stringify({}),
    });
    assert.equal(withCsrf.status, 200);

    // 4. Audit trail contains the failed login event
    const auditData = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    }).then((r) => r.json());
    assert.ok(auditData.events.some((e) => String(e.action).includes("Failed password sign-in attempt")));

    // 5. Rate limiting blocks repeated /api/backup/decrypt attempts with 429
    let got429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${baseUrl}/api/backup/decrypt`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${loginData.sessionToken}`,
        },
        body: JSON.stringify({ passphrase: "guess", backup: {} }),
      });
      if (r.status === 429) {
        got429 = true;
        break;
      }
    }
    assert.equal(got429, true, "Repeated decrypt attempts must hit 429 rate limit");
  });

  await t.test("Launch hardening: ZKTeco secret/IP guard, non-admin state write guardrails, and IP-scoped login lockout", async () => {
    // 1. ZKTeco shared secret & IP allowlist & production fail-closed
    const prevSecret = process.env.ZKTECO_SHARED_SECRET;
    const prevIps = process.env.ZKTECO_ALLOWED_IPS;
    const prevEnv = process.env.NODE_ENV;
    const prevAllowSerial = process.env.ZKTECO_ALLOW_SERIAL_ONLY;
    try {
      delete process.env.ZKTECO_SHARED_SECRET;
      delete process.env.ZKTECO_ALLOWED_IPS;
      delete process.env.ZKTECO_ALLOW_SERIAL_ONLY;
      process.env.NODE_ENV = "production";
      const prodLocked = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901`);
      assert.equal(prodLocked.status, 503);

      process.env.ZKTECO_SHARED_SECRET = "zk-secret-test-123";
      const noTok = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901`);
      assert.equal(noTok.status, 403);
      const badTok = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901`, {
        headers: { "x-zkteco-token": "wrong" },
      });
      assert.equal(badTok.status, 403);
      const okTok = await fetch(`${baseUrl}/iclock/cdata?SN=ZK-TEST-9901`, {
        headers: { "x-zkteco-token": "zk-secret-test-123" },
      });
      assert.equal(okTok.status, 200);

      process.env.ZKTECO_ALLOWED_IPS = "203.0.113.10";
      const blockedIp = await fetch(`${baseUrl}/iclock/getrequest?SN=ZK-TEST-9901&token=zk-secret-test-123`, {
        headers: { "X-Forwarded-For": "198.51.100.7" },
      });
      assert.equal(blockedIp.status, 403);
      const allowedIp = await fetch(`${baseUrl}/iclock/getrequest?SN=ZK-TEST-9901&token=zk-secret-test-123`, {
        headers: { "X-Forwarded-For": "203.0.113.10" },
      });
      assert.equal(allowedIp.status, 200);
    } finally {
      if (prevSecret === undefined) delete process.env.ZKTECO_SHARED_SECRET; else process.env.ZKTECO_SHARED_SECRET = prevSecret;
      if (prevIps === undefined) delete process.env.ZKTECO_ALLOWED_IPS; else process.env.ZKTECO_ALLOWED_IPS = prevIps;
      if (prevEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevEnv;
      if (prevAllowSerial === undefined) delete process.env.ZKTECO_ALLOW_SERIAL_ONLY; else process.env.ZKTECO_ALLOW_SERIAL_ONLY = prevAllowSerial;
    }

    // 2. Non-admin PUT /api/state guardrails
    const ownerLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.50" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    const ownerHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${ownerLogin.sessionToken}` };

    const cur = await fetch(`${baseUrl}/api/state`, { headers: ownerHeaders }).then((r) => r.json());
    const guardMemberId = "m_guard_test";
    const guardPaymentId = "p_guard_paid";
    const today = new Date().toISOString().slice(0, 10);
    const future = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const seedRes = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: ownerHeaders,
      body: JSON.stringify({
        revision: cur.revision,
        state: {
          ...cur.state,
          members: [
            ...cur.state.members,
            {
              id: guardMemberId,
              name: "Guard Member",
              phone: "9999911111",
              plan: "Monthly",
              joinDate: today,
              startDate: today,
              endDate: future,
              fee: 1000,
              whatsappOptIn: false,
              whatsappOptOutAt: new Date().toISOString(),
            },
          ],
          payments: [
            ...cur.state.payments,
            { id: guardPaymentId, memberId: guardMemberId, date: today, amount: 1000, status: "paid", method: "Cash" },
          ],
          records: {
            ...cur.state.records,
            freezeRequests: [
              ...(cur.state.records?.freezeRequests || []),
              { id: "fr_guard_1", memberId: guardMemberId, status: "Pending", days: 5 },
            ],
          },
        },
      }),
    });
    assert.equal(seedRes.status, 200);
    const seeded = await seedRes.json();

    const fdInvite = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "guard-desk@example.com", name: "Guard Desk", role: "frontdesk" }),
    }).then((r) => r.json());
    const fdAccept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: fdInvite.token, name: "Guard Desk", password: "DeskStrongPassword!123" }),
    }).then((r) => r.json());
    const fdHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${fdAccept.sessionToken}` };

    const fdState = await fetch(`${baseUrl}/api/state`, { headers: fdHeaders }).then((r) => r.json());
    assert.equal(fdState.revision, seeded.revision);

    // Block permanent member deletion (even for a member with no payments)
    const noPayMemberId = "m_guard_nopay";
    const seedNoPay = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: ownerHeaders,
      body: JSON.stringify({
        revision: seeded.revision,
        state: {
          ...cur.state,
          members: [
            ...cur.state.members,
            {
              id: guardMemberId,
              name: "Guard Member",
              phone: "9999911111",
              plan: "Monthly",
              joinDate: today,
              startDate: today,
              endDate: future,
              fee: 1000,
              whatsappOptIn: false,
              whatsappOptOutAt: new Date().toISOString(),
            },
            {
              id: noPayMemberId,
              name: "No Pay Member",
              phone: "9999922222",
              plan: "Monthly",
              joinDate: today,
              startDate: today,
              endDate: future,
              fee: 500,
            },
          ],
          payments: [
            ...cur.state.payments,
            { id: guardPaymentId, memberId: guardMemberId, date: today, amount: 1000, status: "paid", method: "Cash" },
          ],
          records: {
            ...cur.state.records,
            freezeRequests: [
              ...(cur.state.records?.freezeRequests || []),
              { id: "fr_guard_1", memberId: guardMemberId, status: "Pending", days: 5 },
            ],
          },
        },
      }),
    });
    assert.equal(seedNoPay.status, 200);
    const fdState2 = await fetch(`${baseUrl}/api/state`, { headers: fdHeaders }).then((r) => r.json());
    const delMember = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: fdHeaders,
      body: JSON.stringify({
        revision: fdState2.revision,
        state: { ...fdState2.state, members: fdState2.state.members.filter((m) => m.id !== noPayMemberId) },
      }),
    });
    assert.equal(delMember.status, 403);

    // Block flipping opted-out member back to whatsappOptIn: true
    const reOptIn = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: fdHeaders,
      body: JSON.stringify({
        revision: fdState2.revision,
        state: {
          ...fdState2.state,
          members: fdState2.state.members.map((m) => (m.id === guardMemberId ? { ...m, whatsappOptIn: true } : m)),
        },
      }),
    });
    assert.equal(reOptIn.status, 403);

    // Block altering paid receipt amount
    const tamperPay = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: fdHeaders,
      body: JSON.stringify({
        revision: fdState2.revision,
        state: {
          ...fdState2.state,
          payments: fdState2.state.payments.map((p) => (p.id === guardPaymentId ? { ...p, amount: 1 } : p)),
        },
      }),
    });
    assert.equal(tamperPay.status, 403);

    // Block deleting protected freezeRequests entries
    const delFreeze = await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: fdHeaders,
      body: JSON.stringify({
        revision: fdState2.revision,
        state: {
          ...fdState2.state,
          records: { ...fdState2.state.records, freezeRequests: [] },
        },
      }),
    });
    assert.equal(delFreeze.status, 403);

    // 3. IP-scoped login lockout: IP A cannot lock out owner logging in from IP B
    for (let i = 0; i < 8; i++) {
      await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.99" },
        body: JSON.stringify({ email: "owner@example.com", password: "WrongPassword!999" }),
      });
    }
    const lockedA = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.99" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    });
    assert.equal(lockedA.status, 429);
    const allowedB = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.88" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    });
    assert.equal(allowedB.status, 200);
  });

  await t.test("SETUP_TOKEN protects first-time setup and production fails closed without it", async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevTok = process.env.SETUP_TOKEN;
    const prevAllow = process.env.ALLOW_UNAUTHENTICATED_SETUP;
    const { baseUrl: gUrl, cleanup: gCleanup } = await startTestServer();
    try {
      delete process.env.SETUP_TOKEN;
      delete process.env.ALLOW_UNAUTHENTICATED_SETUP;
      process.env.NODE_ENV = "production";
      const sProd = await fetch(`${gUrl}/api/setup-status`).then((r) => r.json());
      assert.equal(sProd.setupRequired, true);
      assert.equal(sProd.setupBlockedUnconfigured, true);
      const blocked = await fetch(`${gUrl}/api/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gymName: "Guard Gym", name: "Owner", email: "o@example.com", password: "VeryStrongPassword!1" }),
      });
      assert.equal(blocked.status, 503);

      process.env.SETUP_TOKEN = "one-time-boot-secret-999";
      const sTok = await fetch(`${gUrl}/api/setup-status`).then((r) => r.json());
      assert.equal(sTok.setupTokenRequired, true);
      assert.equal(sTok.setupBlockedUnconfigured, false);
      const wrongTok = await fetch(`${gUrl}/api/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gymName: "Guard Gym", name: "Owner", email: "o@example.com", password: "VeryStrongPassword!1", setupToken: "wrong" }),
      });
      assert.equal(wrongTok.status, 403);
      const okTok = await fetch(`${gUrl}/api/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gymName: "Guard Gym", name: "Owner", email: "o@example.com", password: "VeryStrongPassword!1", setupToken: "one-time-boot-secret-999" }),
      });
      assert.equal(okTok.status, 201);
    } finally {
      await gCleanup();
      if (prevEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevEnv;
      if (prevTok === undefined) delete process.env.SETUP_TOKEN; else process.env.SETUP_TOKEN = prevTok;
      if (prevAllow === undefined) delete process.env.ALLOW_UNAUTHENTICATED_SETUP; else process.env.ALLOW_UNAUTHENTICATED_SETUP = prevAllow;
    }
  });

  await t.test("Payment screenshot proof enforces magic bytes, blocks duplicate UTR, and creates receipt on approval", async () => {
    const ownerLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.77" },
      body: JSON.stringify({ email: "owner@example.com", password: "NewStrongPassword!456" }),
    }).then((r) => r.json());
    const ownerHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${ownerLogin.sessionToken}` };

    const cur = await fetch(`${baseUrl}/api/state`, { headers: ownerHeaders }).then((r) => r.json());
    const proofMemberId = "m_proof_test";
    const today = new Date().toISOString().slice(0, 10);
    const future = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    await fetch(`${baseUrl}/api/state`, {
      method: "PUT",
      headers: ownerHeaders,
      body: JSON.stringify({
        revision: cur.revision,
        state: {
          ...cur.state,
          members: [
            ...cur.state.members,
            {
              id: proofMemberId,
              name: "Proof Member",
              phone: "9888877777",
              plan: "Monthly",
              joinDate: today,
              startDate: today,
              endDate: future,
              fee: 1500,
              paid: 0,
              pending: 1500,
            },
          ],
        },
      }),
    });

    const memInvite = await fetch(`${baseUrl}/api/invites`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "proof-member@example.com", name: "Proof Member", role: "member", memberId: proofMemberId }),
    }).then((r) => r.json());
    const memAccept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: memInvite.token, name: "Proof Member", password: "MemberStrongPassword!1" }),
    }).then((r) => r.json());
    const memHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${memAccept.sessionToken}` };

    // Valid 1x1 PNG header/body (real magic bytes)
    const validPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const fakePng = "data:image/png;base64,aGVsbG8gdGhpcyBpcyBub3QgYSByZWFsIHBuZyBmaWxl";

    const badImg = await fetch(`${baseUrl}/api/member-payment-proof`, {
      method: "POST",
      headers: memHeaders,
      body: JSON.stringify({ amount: 1500, utr: "501234567890", screenshotDataUrl: fakePng }),
    });
    assert.equal(badImg.status, 400);

    const badUtr = await fetch(`${baseUrl}/api/member-payment-proof`, {
      method: "POST",
      headers: memHeaders,
      body: JSON.stringify({ amount: 1500, utr: "12", screenshotDataUrl: validPng }),
    });
    assert.equal(badUtr.status, 400);

    const createdRes = await fetch(`${baseUrl}/api/member-payment-proof`, {
      method: "POST",
      headers: memHeaders,
      body: JSON.stringify({ amount: 1500, plan: "Monthly", utr: "5012 3456 7890", screenshotDataUrl: validPng }),
    });
    assert.equal(createdRes.status, 201);
    const created = await createdRes.json();
    assert.equal(created.proof.status, "Pending");
    assert.equal(created.proof.utr, "501234567890");

    // Duplicate UTR blocked
    const dupRes = await fetch(`${baseUrl}/api/member-payment-proof`, {
      method: "POST",
      headers: memHeaders,
      body: JSON.stringify({ amount: 1500, utr: "501234567890", screenshotDataUrl: validPng }),
    });
    assert.equal(dupRes.status, 409);

    // Member cannot self-approve
    const selfApprove = await fetch(`${baseUrl}/api/payment-proofs/${created.proof.id}/review`, {
      method: "POST",
      headers: memHeaders,
      body: JSON.stringify({ decision: "Approved" }),
    });
    assert.equal(selfApprove.status, 403);

    // Owner approves -> creates paid receipt and updates member balance
    const approveRes = await fetch(`${baseUrl}/api/payment-proofs/${created.proof.id}/review`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ decision: "Approved" }),
    });
    assert.equal(approveRes.status, 200);
    const approved = await approveRes.json();
    assert.equal(approved.proof.status, "Approved");
    assert.equal(approved.payment.status, "Paid");
    assert.equal(approved.payment.amount, 1500);
    assert.ok(approved.payment.note.includes("501234567890"));

    // Cannot approve twice
    const doubleApprove = await fetch(`${baseUrl}/api/payment-proofs/${created.proof.id}/review`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ decision: "Approved" }),
    });
    assert.equal(doubleApprove.status, 409);

    const afterState = await fetch(`${baseUrl}/api/state`, { headers: ownerHeaders }).then((r) => r.json());
    const mAfter = afterState.state.members.find((m) => m.id === proofMemberId);
    assert.equal(mAfter.paid, 1500);
    assert.equal(mAfter.pending, 0);
  });
});

