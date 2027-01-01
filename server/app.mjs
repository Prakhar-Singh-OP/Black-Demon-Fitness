import express from "express";
import { createCipheriv, createDecipheriv, randomBytes, randomInt, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import QRCode from "qrcode";
import { OAuth2Client } from "google-auth-library";
import { createDatabase } from "./database.mjs";
import {
  sendMembershipCard,
  sendTextMessage,
  sendTemplateMessage,
  testWhatsAppConnection,
  syncMetaTemplates,
  verifyWebhookSignature,
  normalizeWhatsAppPhone,
} from "./whatsapp-provider.mjs";
import { phonePe } from "./phonepe-provider.mjs";
import { createWebAuthnService } from "./webauthn-service.mjs";
import {
  BIOMETRIC_ADAPTERS,
  generateDeviceApiKey,
  hashDeviceApiKey,
  isValidDeviceSerial,
  normalizeIncomingAttendanceEvent,
  parseZktecoAttLog,
} from "./biometric-adapter.mjs";
import { isEmailConfigured, sendInviteEmail, sendDpdpNoticeEmail } from "./email-provider.mjs";

const scrypt = promisify(scryptCallback);

const DEFAULT_AUTOMATIONS = [
  { key: "new_member_welcome", name: "New member welcome", description: "Send a welcome message and membership details when a new opted-in member is registered.", timingLabel: "Immediate", timingOffsetHours: 0, templateName: "welcome_member", customBody: "Welcome to {gym}, {name}! Your {plan} membership is active until {endDate}." },
  { key: "expiry_reminder_7d", name: "Expiry reminder (7 days)", description: "Notify opted-in members seven days before their membership expires.", timingLabel: "7 days before expiry", timingOffsetHours: -168, templateName: "membership_expiry_reminder", customBody: "Hi {name}, your {plan} membership at {gym} expires on {endDate}. Reply to renew." },
  { key: "expiry_reminder_1d", name: "Expiry reminder (1 day)", description: "Final gentle reminder one day prior to membership expiry.", timingLabel: "1 day before expiry", timingOffsetHours: -24, templateName: "membership_expiry_final", customBody: "Hi {name}, your {plan} membership at {gym} expires tomorrow ({endDate})." },
  { key: "renewal_confirmation", name: "Membership renewal confirmation", description: "Confirm updated validity dates after a membership renewal.", timingLabel: "On renewal", timingOffsetHours: 0, templateName: "renewal_confirmed", customBody: "Thank you {name}! Your {plan} membership at {gym} is renewed until {endDate}." },
  { key: "payment_confirmation", name: "Payment confirmation", description: "Send a verified receipt notice once payment is confirmed paid.", timingLabel: "On payment", timingOffsetHours: 0, templateName: "payment_received", customBody: "Hi {name}, we received your payment of {amount} at {gym}. Thank you!" },
  { key: "payment_due_reminder", name: "Pending payment reminder", description: "Follow up on dues recorded on the member profile.", timingLabel: "Every 3 days while due", timingOffsetHours: 72, templateName: "payment_reminder", customBody: "Hi {name}, a balance of {amount} is pending on your {gym} account. Let us know if you need help." },
  { key: "attendance_checkin", name: "Check-in confirmation", description: "Optional attendance confirmation after QR or desk check-in.", timingLabel: "On check-in", timingOffsetHours: 0, templateName: "checkin_notice", customBody: "Checked in at {gym}! Have a great workout, {name}." },
  { key: "birthday_greeting", name: "Birthday greeting", description: "Send birthday wishes using the date of birth saved on the member profile.", timingLabel: "9:00 AM on birthday", timingOffsetHours: 0, templateName: "birthday_wishes", customBody: "Happy Birthday, {name}! Wishing you strength and health from everyone at {gym}." },
  { key: "enquiry_followup", name: "Enquiry follow-up", description: "Remind staff or reach out to opted-in prospective leads after an enquiry.", timingLabel: "24 hours after enquiry", timingOffsetHours: 24, templateName: "enquiry_followup", customBody: "Hi {name}, thanks for enquiring at {gym}. Ready to book your gym tour?" },
  { key: "inactivity_reminder", name: "Inactivity check-in", description: "Gentle check-in when an active member has not visited for 10 days.", timingLabel: "After 10 days absent", timingOffsetHours: 240, templateName: "miss_you_checkin", customBody: "Hey {name}, we missed you at {gym}! Hope to see you back on the floor soon." },
];

const DEFAULT_TEMPLATES = [
  { name: "membership_card_thank_you", category: "UTILITY", headerType: "IMAGE", bodyText: "Hi {{1}}, thank you for choosing the {{2}} plan at Black Demon Fitness. Your membership card is attached.", variables: ["member_name", "plan_name"] },
  { name: "membership_expiry_reminder", category: "UTILITY", headerType: "NONE", bodyText: "Hi {{1}}, your {{2}} membership at {{3}} expires on {{4}}. Reply if you would like to renew.", variables: ["member_name", "plan_name", "gym_name", "end_date"] },
  { name: "payment_received", category: "UTILITY", headerType: "NONE", bodyText: "Hi {{1}}, we have confirmed your payment of {{2}} at {{3}}. Thank you for training with us.", variables: ["member_name", "amount", "gym_name"] },
  { name: "payment_reminder", category: "UTILITY", headerType: "NONE", bodyText: "Hi {{1}}, our records show {{2}} pending for your {{3}} membership. Please contact the desk if already paid.", variables: ["member_name", "amount", "gym_name"] },
  { name: "welcome_member", category: "UTILITY", headerType: "NONE", bodyText: "Welcome to {{1}}, {{2}}! Your {{3}} plan is active until {{4}}. Ask our front desk for your QR check-in guide.", variables: ["gym_name", "member_name", "plan_name", "end_date"] },
  { name: "gym_announcement", category: "MARKETING", headerType: "NONE", bodyText: "Notice from {{1}}: {{2}}. Reply STOP to opt out of promotional notices.", variables: ["gym_name", "announcement_text"] },
];

const roleSections = {
  admin: null,
  manager: ["members", "archivedMembers", "attendance", "payments", "records", "activity"],
  trainer: ["members", "archivedMembers", "attendance", "records", "activity"],
  frontdesk: ["members", "archivedMembers", "attendance", "payments", "records", "activity"],
  accountant: ["members", "payments", "records", "activity"],
  member: [],
};

const recordModulesByRole = {
  admin: null,
  manager: null,
  trainer: ["plans", "planAddOns", "templates", "progressLogs", "freezeRequests", "transformations", "coaches"],
  frontdesk: ["enquiries", "referrals", "templates", "messageHistory", "guestPasses", "freezeRequests", "paymentProofs"],
  accountant: ["expenses", "paymentProofs"],
  member: [],
};

const VALID_APP_TABS = new Set([
  "dashboard",
  "members",
  "archive",
  "clients",
  "reminders",
  "attendance",
  "enquiries",
  "referrals",
  "payments",
  "invoices",
  "plans",
  "shop",
  "expenses",
  "reports",
  "training",
  "classes",
  "showcase",
  "engage",
  "staff",
  "trainers",
  "hr",
  "whatsapp",
  "templates",
  "bulk-messages",
  "message-history",
  "devices",
  "qr-checkin",
  "import",
  "payment-settings",
  "branches",
  "feedback",
  "support",
  "audit",
  "settings",
  "portal",
]);

const ROLE_DEFAULT_TABS = {
  admin: Array.from(VALID_APP_TABS),
  manager: [
    "dashboard", "members", "archive", "clients", "reminders", "attendance", "enquiries", "referrals",
    "payments", "invoices", "plans", "shop", "expenses", "reports",
    "training", "classes", "showcase", "engage",
    "staff", "trainers", "hr",
    "whatsapp", "templates", "bulk-messages", "message-history", "devices",
    "qr-checkin", "import", "payment-settings", "branches", "feedback", "support", "audit", "settings", "portal",
  ],
  trainer: [
    "dashboard", "members", "clients", "attendance", "plans", "training", "classes", "showcase", "engage", "qr-checkin", "support", "settings",
  ],
  frontdesk: [
    "dashboard", "members", "reminders", "attendance", "enquiries", "referrals",
    "payments", "invoices", "shop", "classes", "engage",
    "whatsapp", "templates", "message-history", "qr-checkin", "feedback", "support", "settings", "portal",
  ],
  accountant: [
    "dashboard", "members", "payments", "invoices", "shop", "expenses", "reports", "hr", "payment-settings", "support", "settings",
  ],
  member: ["portal", "settings"],
};

const TAB_TO_SECTIONS = {
  dashboard: ["members", "attendance", "payments"],
  members: ["members", "records"],
  archive: ["archivedMembers"],
  clients: ["members", "records"],
  reminders: ["members", "records"],
  attendance: ["members", "attendance"],
  enquiries: ["records"],
  referrals: ["members", "records"],
  payments: ["members", "payments"],
  invoices: ["members", "payments"],
  plans: ["records"],
  shop: ["members", "payments", "records"],
  expenses: ["records"],
  reports: ["members", "attendance", "payments", "records"],
  training: ["members", "records"],
  classes: ["members", "records"],
  showcase: ["records"],
  engage: ["members", "attendance", "records"],
  staff: ["records"],
  trainers: ["members", "records"],
  hr: ["records"],
  whatsapp: ["members", "records"],
  templates: ["records"],
  "bulk-messages": ["members", "records"],
  "message-history": ["records"],
  devices: ["members", "attendance"],
  "qr-checkin": ["members", "attendance"],
  import: ["members", "archivedMembers", "attendance", "payments", "records"],
  "payment-settings": ["payments"],
  branches: ["records"],
  feedback: ["records"],
  support: ["records"],
  audit: [],
  settings: [],
  portal: ["members", "attendance", "payments"],
};

const TAB_TO_RECORD_MODULES = {
  members: ["joinRequests", "progressLogs", "freezeRequests", "guestPasses"],
  clients: ["ptLogs", "trainingTemplates", "progressLogs"],
  reminders: ["reminders", "reminderLogs"],
  enquiries: ["enquiries"],
  referrals: ["referrals", "guestPasses"],
  plans: ["plans", "planAddOns"],
  payments: ["paymentProofs"],
  invoices: ["paymentProofs"],
  shop: ["shopProducts"],
  expenses: ["expenses"],
  reports: ["expenses", "shopProducts", "ptLogs", "enquiries", "progressLogs"],
  training: ["trainingTemplates", "progressLogs"],
  classes: ["classes", "classBookings"],
  showcase: ["transformations", "coaches"],
  engage: ["challenges", "reviews"],
  staff: ["staff"],
  trainers: ["ptLogs", "staff", "progressLogs"],
  hr: ["staffAttendance", "staffShifts", "staffSalaries", "staff"],
  templates: ["templates"],
  "bulk-messages": ["bulkMessages"],
  "message-history": ["messageHistory"],
  branches: ["branches"],
  feedback: ["feedback"],
  support: ["support"],
};

const STAFF_ROLES = new Set(["manager", "trainer", "frontdesk", "accountant"]);
const INVITABLE_ROLES = new Set(["manager", "trainer", "frontdesk", "accountant", "member"]);

function parseAllowedTabs(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    const filtered = Array.from(new Set(raw.filter((t) => typeof t === "string" && VALID_APP_TABS.has(t))));
    return filtered.length ? filtered : null;
  }
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const filtered = Array.from(new Set(parsed.filter((t) => typeof t === "string" && VALID_APP_TABS.has(t))));
    return filtered.length ? filtered : null;
  } catch {
    return null;
  }
}

function normalizeAllowedTabsInput(input, role) {
  if (role === "admin" || role === "member") return null;
  if (input === null || input === undefined) return null;
  if (!Array.isArray(input)) {
    throw Object.assign(new Error("Custom tab permissions must be a list of tabs."), { status: 400 });
  }
  const unique = [];
  for (const item of input) {
    if (typeof item !== "string" || !VALID_APP_TABS.has(item)) {
      throw Object.assign(new Error(`Invalid tab permission: ${String(item).slice(0, 40)}`), { status: 400 });
    }
    if (!unique.includes(item)) unique.push(item);
  }
  if (unique.length === 0) {
    throw Object.assign(new Error("Select at least one tab for this staff account."), { status: 400 });
  }
  // Staff always keep Security & Settings page to manage their own passkey/account
  if (!unique.includes("settings")) unique.push("settings");
  return unique;
}

function effectiveTabsForSession(session) {
  if (session.role === "admin") return ROLE_DEFAULT_TABS.admin;
  if (session.role === "member") return ROLE_DEFAULT_TABS.member;
  return parseAllowedTabs(session.allowed_tabs) || ROLE_DEFAULT_TABS[session.role] || ["settings"];
}

function effectiveSectionsForSession(session) {
  if (session.role === "admin") return ["members", "archivedMembers", "attendance", "payments", "records", "activity"];
  if (session.role === "member") return [];
  const custom = parseAllowedTabs(session.allowed_tabs);
  if (!custom) return roleSections[session.role] || [];
  const out = new Set();
  for (const tab of custom) {
    for (const sec of TAB_TO_SECTIONS[tab] || []) out.add(sec);
  }
  if (out.size > 0) out.add("activity");
  return Array.from(out);
}

function effectiveRecordModulesForSession(session) {
  if (session.role === "admin") return null;
  if (session.role === "member") return [];
  const custom = parseAllowedTabs(session.allowed_tabs);
  if (!custom) return recordModulesByRole[session.role];
  const out = new Set();
  for (const tab of custom) {
    for (const mod of TAB_TO_RECORD_MODULES[tab] || []) out.add(mod);
  }
  return Array.from(out);
}

function hasTabAccess(session, tabId) {
  if (!session) return false;
  if (session.role === "admin") return true;
  return effectiveTabsForSession(session).includes(tabId);
}

const sessionLifetimeMs = 14 * 24 * 60 * 60 * 1000;
const sessionAbsoluteMaxMs = 30 * 24 * 60 * 60 * 1000;
// Pre-computed dummy salt/hash used for constant-time scrypt on unknown emails
const DUMMY_PASSWORD_SALT = "00112233445566778899aabbccddeeff";
const DUMMY_PASSWORD_HASH = "0".repeat(128);

function normalizeMobile(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function safeMobile(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return trimmed.slice(0, 20);
}
const inviteLifetimeMs = 48 * 60 * 60 * 1000;
const maxBodyBytes = 25 * 1024 * 1024;

export async function createBackendApp({ dataDirectory }) {
  const database = createDatabase({ dataDirectory });
  await database.initialize();

  const webAuthn = createWebAuthnService({ database });
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  const gymTimeZone = process.env.GYM_TIME_ZONE || "Asia/Kolkata";
  const gymDateFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: gymTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const loginAttempts = new Map();
  const loginIpAttempts = new Map();
  const authAttempts = new Map();
  const contactAttempts = new Map();
  const actionAttempts = new Map();
  const webhookAttempts = new Map();
  const deviceAttempts = new Map();
  const sseClients = new Set();

  function nowIso() {
    return new Date().toISOString();
  }

  function tokenHash(value) {
    return createHash("sha256").update(String(value)).digest("hex");
  }

  function dateForGym(instant = new Date()) {
    const parts = Object.fromEntries(gymDateFormatter.formatToParts(instant).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  function isSecureRequest(req) {
    if (process.env.COOKIE_SECURE === "true") return true;
    if (process.env.NODE_ENV === "production" && !["localhost", "127.0.0.1", "::1"].includes(req.hostname)) return true;
    const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    return req.secure || proto === "https";
  }

  function requestOrigin(req) {
    const configured = (process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || "").replace(/\/$/, "");
    if (configured) {
      try {
        return new URL(configured).origin;
      } catch {
        // Fall through only if misconfigured
      }
    }
    const proto = isSecureRequest(req) ? "https" : "http";
    const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000").split(",")[0].trim();
    const safeHost = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(rawHost) ? rawHost : "localhost:3000";
    return `${proto}://${safeHost}`;
  }

  function isSameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true; // non-browser / curl / same-origin fetch without Origin header
    try {
      const originUrl = new URL(origin);
      const originHost = originUrl.origin;
      const expected = new URL(requestOrigin(req)).origin;
      if (originHost === expected) return true;
      const configured = (process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || "").replace(/\/$/, "");
      if (!configured) {
        const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
        if (rawHost && /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(rawHost) && originUrl.host === rawHost) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  function googleConfig() {
    return {
      clientId: (process.env.GOOGLE_CLIENT_ID || "").trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
      redirectUri: (process.env.GOOGLE_REDIRECT_URI || "").trim(),
    };
  }

  function googleAuthConfigured() {
    const cfg = googleConfig();
    return Boolean(cfg.clientId && cfg.clientSecret);
  }

  function envWhatsAppConfig() {
    return {
      cloudApiEnabled: process.env.WHATSAPP_CLOUD_API_ENABLED === "true",
      accessToken: (process.env.WHATSAPP_ACCESS_TOKEN || "").trim(),
      phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
      wabaId: (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "").trim(),
      webhookVerifyToken: (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "").trim(),
      appSecret: (process.env.WHATSAPP_APP_SECRET || "").trim(),
      templateName: (process.env.WHATSAPP_CARD_TEMPLATE || "membership_card_thank_you").trim(),
      templateLanguage: (process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en").trim(),
      countryCode: (process.env.WHATSAPP_COUNTRY_CODE || "91").replace(/\D/g, "") || "91",
      graphVersion: (process.env.WHATSAPP_GRAPH_API_VERSION || "v22.0").trim(),
    };
  }

  async function effectiveWhatsAppConfig(gymId) {
    const envCfg = envWhatsAppConfig();
    const row = gymId
      ? await database.prepare("SELECT * FROM whatsapp_settings WHERE gym_id=?").get(gymId)
      : null;
    return {
      cloudApiEnabled: envCfg.cloudApiEnabled,
      accessToken: envCfg.accessToken,
      phoneNumberId: row?.phone_number_id || envCfg.phoneNumberId,
      wabaId: row?.waba_id || envCfg.wabaId,
      webhookVerifyToken: envCfg.webhookVerifyToken,
      appSecret: envCfg.appSecret,
      templateName: row?.card_template || envCfg.templateName,
      templateLanguage: row?.template_language || envCfg.templateLanguage,
      countryCode: row?.default_country_code || envCfg.countryCode,
      graphVersion: row?.graph_version || envCfg.graphVersion,
      hasEnvToken: Boolean(envCfg.accessToken),
      hasWebhookVerifyToken: Boolean(envCfg.webhookVerifyToken || row?.webhook_verify_token_hash),
    };
  }

  function isWhatsAppReady(cfg) {
    return Boolean(
      cfg.cloudApiEnabled &&
      cfg.accessToken &&
      /^\d{5,30}$/.test(cfg.phoneNumberId) &&
      /^v\d+\.\d+$/.test(cfg.graphVersion),
    );
  }

  function safeEmail(value) {
    return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  }

  function parseCookies(header = "") {
    return Object.fromEntries(
      String(header).split(";").map((part) => {
        const idx = part.indexOf("=");
        if (idx < 0) return ["", ""];
        try {
          return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim())];
        } catch {
          return ["", ""];
        }
      }).filter(([k]) => k),
    );
  }

  function appendSetCookie(res, cookieStr) {
    const existing = res.getHeader("Set-Cookie");
    if (!existing) res.setHeader("Set-Cookie", cookieStr);
    else if (Array.isArray(existing)) res.setHeader("Set-Cookie", [...existing, cookieStr]);
    else res.setHeader("Set-Cookie", [String(existing), cookieStr]);
  }

  function cookieAttrs(req, maxAgeSeconds, path = "/") {
    const secure = isSecureRequest(req);
    const configuredSameSite = String(process.env.COOKIE_SAMESITE || "").trim().toLowerCase();
    const parts = [`Path=${path}`, "HttpOnly", `Max-Age=${maxAgeSeconds}`];
    if (secure) {
      parts.push("Secure");
      if (configuredSameSite === "strict") {
        parts.push("SameSite=Strict");
      } else if (configuredSameSite === "lax") {
        parts.push("SameSite=Lax");
      } else {
        // Required for cross-site HTTPS iframe previews
        parts.push("SameSite=None", "Partitioned");
      }
    } else {
      parts.push("SameSite=Lax");
    }
    return parts.join("; ");
  }

  function sendSessionCookie(req, res, rawToken) {
    appendSetCookie(res, `bdf_session=${encodeURIComponent(rawToken)}; ${cookieAttrs(req, Math.floor(sessionLifetimeMs / 1000))}`);
  }

  function clearSessionCookie(req, res) {
    appendSetCookie(res, `bdf_session=; ${cookieAttrs(req, 0)}`);
  }

  async function hashPassword(password) {
    if (typeof password !== "string" || password.length < 12 || password.length > 200) {
      throw Object.assign(new Error("Use a password with at least 12 characters."), { status: 400 });
    }
    const salt = randomBytes(16);
    const hash = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    return { salt: salt.toString("hex"), hash: Buffer.from(hash).toString("hex") };
  }

  async function verifyPassword(password, saltHex, hashHex) {
    if (typeof password !== "string" || password.length > 200) return false;
    const expected = Buffer.from(hashHex, "hex");
    const actual = Buffer.from(
      await scrypt(password, Buffer.from(saltHex, "hex"), expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }),
    );
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  async function createSession(req, res, user) {
    const rawToken = randomBytes(32).toString("base64url");
    const csrf = randomBytes(32).toString("base64url");
    await database.prepare(
      "INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at,created_at) VALUES(?,?,?,?,?)",
    ).run(tokenHash(rawToken), user.id, csrf, Date.now() + sessionLifetimeMs, nowIso());
    await database.prepare("UPDATE users SET last_login=? WHERE id=?").run(nowIso(), user.id);
    sendSessionCookie(req, res, rawToken);
    return { csrf, sessionToken: rawToken };
  }

  async function sessionFor(req) {
    let raw = "";
    let authType = "cookie";
    const authHeader = String(req.headers.authorization || "");
    if (authHeader.startsWith("Bearer ")) {
      raw = authHeader.slice(7).trim();
      authType = "bearer";
    } else {
      const cookies = parseCookies(req.headers.cookie);
      raw = cookies.bdf_session || "";
    }
    if (!raw || raw.length > 200) return null;
    const session = await database.prepare(`
      SELECT s.token_hash,s.csrf_token,s.expires_at,s.created_at,u.id AS user_id,u.gym_id,u.email,u.name,u.phone,u.role,u.member_id,u.active,u.allowed_tabs,g.name AS gym_name
      FROM sessions s JOIN users u ON u.id=s.user_id JOIN gyms g ON g.id=u.gym_id
      WHERE s.token_hash=? AND s.expires_at>?
    `).get(tokenHash(raw), Date.now());
    if (!session || session.active !== 1) return null;
    const createdMs = Date.parse(session.created_at || "");
    if (!Number.isNaN(createdMs) && Date.now() - createdMs > sessionAbsoluteMaxMs) {
      await database.prepare("DELETE FROM sessions WHERE token_hash=?").run(session.token_hash);
      return null;
    }
    if (session.expires_at - Date.now() < sessionLifetimeMs / 2) {
      const nextExpiry = Math.min(
        Date.now() + sessionLifetimeMs,
        !Number.isNaN(createdMs) ? createdMs + sessionAbsoluteMaxMs : Date.now() + sessionLifetimeMs,
      );
      await database.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?")
        .run(nextExpiry, session.token_hash);
    }
    return { ...session, rawToken: raw, authType };
  }

  async function requireSession(req, res, options = {}) {
    const session = await sessionFor(req);
    if (!session) {
      res.status(401).json({ error: "Please sign in to continue." });
      return null;
    }
    if (options.csrf && !requireCsrf(req, res, session)) {
      return null;
    }
    return session;
  }

  function requireCsrf(req, res, session) {
    if (!isSameOrigin(req)) {
      res.status(403).json({ error: "The request origin could not be verified. Reload and try again." });
      return false;
    }
    // Bearer token sessions held in JS memory are immune to CSRF
    if (session.authType === "bearer") return true;
    const supplied = req.headers["x-csrf-token"];
    const expected = Buffer.from(session.csrf_token || "");
    const actual = Buffer.from(typeof supplied === "string" ? supplied : "");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      res.status(403).json({ error: "Your security token expired. Reload the page and try again." });
      return false;
    }
    return true;
  }

  async function audit(gymId, userId, action) {
    await database.prepare("INSERT INTO audit_events(id,gym_id,user_id,action,created_at) VALUES(?,?,?,?,?)")
      .run(randomUUID(), gymId, userId, String(action).slice(0, 180), nowIso());
  }

  function publicUser(user) {
    return {
      id: user.id ?? user.user_id,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      role: user.role,
      memberId: user.member_id || null,
      allowedTabs: parseAllowedTabs(user.allowed_tabs),
      gymName: user.gym_name,
      gymTimeZone,
    };
  }

  function validateState(value) {
    if (!value || !Array.isArray(value.members) || !Array.isArray(value.attendance) || !Array.isArray(value.payments)) {
      throw Object.assign(new Error("Gym data has an invalid or unsupported format."), { status: 400 });
    }
    if (value.version !== undefined && value.version !== 1) {
      throw Object.assign(new Error("Gym data has an invalid or unsupported format."), { status: 400 });
    }
    const state = JSON.parse(JSON.stringify(value));
    state.version = 1;
    const sections = ["members", "archivedMembers", "attendance", "payments"];
    let recordCount = 0;
    for (const section of sections) {
      if (state[section] === undefined) state[section] = [];
      if (!Array.isArray(state[section]) || state[section].length > 50000) {
        throw Object.assign(new Error(`Invalid ${section} data.`), { status: 400 });
      }
      recordCount += state[section].length;
    }
    if (!state.records || typeof state.records !== "object" || Array.isArray(state.records)) state.records = {};
    for (const [mod, records] of Object.entries(state.records)) {
      if (!Array.isArray(records) || records.length > 50000) {
        throw Object.assign(new Error(`Invalid ${mod} records.`), { status: 400 });
      }
      recordCount += records.length;
    }
    if (recordCount > 100000) throw Object.assign(new Error("Too many records in a single update."), { status: 413 });
    const settings = state.settings && typeof state.settings === "object" && !Array.isArray(state.settings) ? state.settings : {};
    state.settings = {
      ...settings,
      dateFormat: settings.dateFormat === "numeric" ? "numeric" : "readable",
      messageLanguage: ["hindi", "hinglish"].includes(settings.messageLanguage) ? settings.messageLanguage : "en",
      logo: settings.logo ? sanitizeDataImage(settings.logo, 400000) : "",
      customUpiQr: settings.customUpiQr ? sanitizeDataImage(settings.customUpiQr, 450000) : "",
      instagram: safeHttpUrl(settings.instagram),
      facebook: safeHttpUrl(settings.facebook),
      youtube: safeHttpUrl(settings.youtube),
      googleReviewUrl: safeHttpUrl(settings.googleReviewUrl),
      privacyContactName: String(settings.privacyContactName || "").trim().slice(0, 80),
      privacyContactEmail: settings.privacyContactEmail && safeEmail(String(settings.privacyContactEmail).trim().toLowerCase())
        ? String(settings.privacyContactEmail).trim().toLowerCase().slice(0, 254)
        : "",
      privacyContactPhone: String(settings.privacyContactPhone || "").trim().slice(0, 30),
      dataRetentionMonths: boundedInt(settings.dataRetentionMonths, 24, 6, 120),
      privacyNoticeVersion: String(settings.privacyNoticeVersion || "2027-01").trim().slice(0, 32),
      preErasureNoticeHours: boundedInt(settings.preErasureNoticeHours, 48, 48, 720),
      dpdpAuditRetentionDays: boundedInt(settings.dpdpAuditRetentionDays, 365, 365, 3650),
      consentManagerContactUrl: safeHttpUrl(settings.consentManagerContactUrl),
      dpdpEncryptedBackupVerifiedAt: String(settings.dpdpEncryptedBackupVerifiedAt || "").trim().slice(0, 40),
      dpdpVendorDpas: Array.isArray(settings.dpdpVendorDpas)
        ? settings.dpdpVendorDpas.slice(0, 20).map((d) => ({
            vendor: String(d?.vendor || "").trim().slice(0, 80),
            status: ["signed", "not_used"].includes(d?.status) ? d.status : "pending",
            signedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.signedDate || "")) ? String(d.signedDate) : "",
            notes: String(d?.notes || "").trim().slice(0, 200),
          })).filter((d) => d.vendor)
        : [],
      dpdpLegalReview: settings.dpdpLegalReview && typeof settings.dpdpLegalReview === "object" && !Array.isArray(settings.dpdpLegalReview)
        ? {
            reviewerName: String(settings.dpdpLegalReview.reviewerName || "").trim().slice(0, 120),
            reviewedAt: /^\d{4}-\d{2}-\d{2}$/.test(String(settings.dpdpLegalReview.reviewedAt || "")) ? String(settings.dpdpLegalReview.reviewedAt) : "",
            noticeVersion: String(settings.dpdpLegalReview.noticeVersion || "").trim().slice(0, 32),
            languagesReviewed: Array.isArray(settings.dpdpLegalReview.languagesReviewed)
              ? settings.dpdpLegalReview.languagesReviewed.map((l) => String(l).trim().slice(0, 8)).filter(Boolean).slice(0, 25)
              : [],
          }
        : undefined,
    };
    if (Array.isArray(state.records?.transformations)) {
      state.records.transformations = state.records.transformations.map((tr) =>
        tr && typeof tr === "object"
          ? {
              ...tr,
              beforePhoto: tr.beforePhoto ? sanitizeDataImage(tr.beforePhoto, 360000) : "",
              afterPhoto: tr.afterPhoto ? sanitizeDataImage(tr.afterPhoto, 360000) : "",
            }
          : tr,
      );
    }
    if (Array.isArray(state.records?.coaches)) {
      state.records.coaches = state.records.coaches.map((c) =>
        c && typeof c === "object"
          ? { ...c, photo: c.photo ? sanitizeDataImage(c.photo, 360000) : "" }
          : c,
      );
    }
    const ids = new Set();
    for (const member of [...state.members, ...state.archivedMembers]) {
      if (!member || typeof member.id !== "string" || member.id.length > 100 || ids.has(member.id) || typeof member.name !== "string" || !member.name.trim() || member.name.length > 80) {
        throw Object.assign(new Error("A member record is invalid."), { status: 400 });
      }
      if (member.whatsappOptIn !== undefined && typeof member.whatsappOptIn !== "boolean") {
        throw Object.assign(new Error("A member WhatsApp consent setting is invalid."), { status: 400 });
      }
      const photoVal = member.photoDataUrl || member.photo;
      if (photoVal && (typeof photoVal !== "string" || photoVal.length > 180000 || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(photoVal))) {
        throw Object.assign(new Error("A member photo must be a compressed JPEG smaller than 135 KB."), { status: 400 });
      }
      ids.add(member.id);
    }
    const attendanceIds = new Set();
    const dailyVisits = new Set();
    for (const entry of state.attendance) {
      if (!entry || typeof entry.id !== "string" || attendanceIds.has(entry.id) || !ids.has(entry.memberId) || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
        throw Object.assign(new Error("An attendance record is invalid."), { status: 400 });
      }
      if (typeof entry.checkIn !== "string" || Number.isNaN(Date.parse(entry.checkIn))) {
        entry.checkIn = (typeof entry.createdAt === "string" && !Number.isNaN(Date.parse(entry.createdAt)))
          ? entry.createdAt
          : `${entry.date}T00:00:00.000Z`;
      }
      const visitKey = `${entry.memberId}:${entry.date}`;
      if (dailyVisits.has(visitKey)) {
        throw Object.assign(new Error("An attendance record is invalid."), { status: 400 });
      }
      attendanceIds.add(entry.id);
      dailyVisits.add(visitKey);
    }
    const paymentIds = new Set();
    const validStatuses = new Set(["paid", "due", "pending", "failed", "refunded"]);
    for (const payment of state.payments) {
      const normalizedStatus = String(payment?.status || "").toLowerCase();
      if (!payment || typeof payment.id !== "string" || paymentIds.has(payment.id) || !ids.has(payment.memberId) || typeof payment.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(payment.date) || !Number.isFinite(Number(payment.amount)) || Number(payment.amount) < 0 || !validStatuses.has(normalizedStatus)) {
        throw Object.assign(new Error("A payment record is invalid."), { status: 400 });
      }
      paymentIds.add(payment.id);
    }
    if (!Array.isArray(state.activity)) state.activity = [];
    if (Buffer.byteLength(JSON.stringify(state)) > maxBodyBytes) {
      throw Object.assign(new Error("Gym data is too large to save."), { status: 413 });
    }
    return state;
  }

  function boundedInt(val, fallback, min, max) {
    const num = Math.round(Number(val));
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function sharedDisplaySettings(fullState, gymName) {
    const s = fullState.settings || {};
    return {
      gymName: s.gymName || gymName,
      dateFormat: s.dateFormat || "readable",
      messageLanguage: s.messageLanguage || "en",
      gymTimings: s.gymTimings || "6 AM – 10 PM",
      floorCapacity: boundedInt(s.floorCapacity, 35, 5, 500),
      crowdWindowMinutes: boundedInt(s.crowdWindowMinutes, 75, 15, 240),
      maxFreezeDays: boundedInt(s.maxFreezeDays, 30, 1, 120),
      guestPassExpiryDays: boundedInt(s.guestPassExpiryDays, 7, 1, 30),
      referralBonus: s.referralBonus || "",
      upi: String(s.upi || "").trim().slice(0, 120),
      upiName: String(s.upiName || s.name || gymName || "").trim().slice(0, 80),
      customUpiQr: sanitizeDataImage(s.customUpiQr, 450000),
      privacyContactName: String(s.privacyContactName || "").trim().slice(0, 80),
      privacyContactEmail: String(s.privacyContactEmail || "").trim().slice(0, 254),
      privacyContactPhone: String(s.privacyContactPhone || "").trim().slice(0, 30),
      dataRetentionMonths: boundedInt(s.dataRetentionMonths, 24, 6, 120),
      privacyNoticeVersion: String(s.privacyNoticeVersion || "2027-01").trim().slice(0, 32),
      preErasureNoticeHours: boundedInt(s.preErasureNoticeHours, 48, 48, 720),
      dpdpAuditRetentionDays: boundedInt(s.dpdpAuditRetentionDays, 365, 365, 3650),
      consentManagerContactUrl: safeHttpUrl(s.consentManagerContactUrl),
    };
  }

  function scopedState(fullState, session) {
    if (session.role === "admin") return fullState;
    if (session.role === "member") {
      const id = session.member_id;
      if (!id) return { version: 1, members: [], archivedMembers: [], attendance: [], payments: [], records: {}, activity: [], settings: sharedDisplaySettings(fullState, session.gym_name) };
      const allProgress = Array.isArray(fullState.records?.progressLogs) ? fullState.records.progressLogs : [];
      const allPasses = Array.isArray(fullState.records?.guestPasses) ? fullState.records.guestPasses : [];
      const allFreezes = Array.isArray(fullState.records?.freezeRequests) ? fullState.records.freezeRequests : [];
      const allClassBookings = Array.isArray(fullState.records?.classBookings) ? fullState.records.classBookings : [];
      const allPrivacyRequests = Array.isArray(fullState.records?.privacyRequests) ? fullState.records.privacyRequests : [];
      const allConsentManagers = Array.isArray(fullState.records?.consentManagerLinks) ? fullState.records.consentManagerLinks : [];
      const allPaymentProofs = Array.isArray(fullState.records?.paymentProofs) ? fullState.records.paymentProofs : [];
      return {
        version: 1,
        members: fullState.members.filter((m) => m.id === id),
        archivedMembers: [],
        attendance: fullState.attendance.filter((e) => e.memberId === id),
        payments: fullState.payments.filter((p) => p.memberId === id),
        records: {
          announcements: fullState.records?.announcements || [],
          plans: fullState.records?.plans || [],
          planAddOns: (fullState.records?.planAddOns || []).filter((a) => a.active !== false),
          classes: fullState.records?.classes || [],
          classBookings: allClassBookings.filter((b) => b.memberId === id),
          progressLogs: allProgress.filter((p) => p.memberId === id),
          guestPasses: allPasses.filter((g) => g.referrerMemberId === id),
          freezeRequests: allFreezes.filter((f) => f.memberId === id),
          privacyRequests: allPrivacyRequests.filter((r) => r.memberId === id),
          consentManagerLinks: allConsentManagers.filter((c) => c.memberId === id),
          paymentProofs: allPaymentProofs.filter((p) => p.memberId === id),
        },
        activity: [],
        settings: sharedDisplaySettings(fullState, session.gym_name),
      };
    }
    const allowed = effectiveSectionsForSession(session);
    const scoped = { version: 1, members: [], archivedMembers: [], attendance: [], payments: [], records: {}, activity: [], settings: sharedDisplaySettings(fullState, session.gym_name) };
    const allowedMods = effectiveRecordModulesForSession(session);
    for (const key of allowed) {
      if (key === "records") {
        const records = fullState.records || {};
        if (allowedMods === null) {
          scoped.records = records;
        } else {
          const picked = {};
          for (const mod of allowedMods) picked[mod] = records[mod] || [];
          scoped.records = picked;
        }
      } else {
        scoped[key] = fullState[key] || [];
      }
    }
    return scoped;
  }

  function roleCanManagePayments(sessionOrRole) {
    if (sessionOrRole && typeof sessionOrRole === "object") {
      return sessionOrRole.role === "admin" || hasTabAccess(sessionOrRole, "payments") || hasTabAccess(sessionOrRole, "invoices");
    }
    return sessionOrRole === "admin" || roleSections[sessionOrRole]?.includes("payments") === true;
  }

  async function getStoredState(gymId) {
    const row = await database.prepare("SELECT revision,payload FROM app_state WHERE gym_id=?").get(gymId);
    if (!row) throw Object.assign(new Error("Gym data was not found."), { status: 404 });
    return { revision: Number(row.revision), state: validateState(JSON.parse(row.payload)) };
  }

  function broadcastState(gymId, revision, actor) {
    const message = `event: state\ndata: ${JSON.stringify({ revision, actor })}\n\n`;
    for (const client of sseClients) {
      if (client.gymId === gymId) {
        try { client.res.write(message); } catch { sseClients.delete(client); }
      }
    }
  }

  function checkRateLimit(map, key, limit = 10, windowMs = 15 * 60 * 1000) {
    const now = Date.now();
    if (map.size > 500) {
      for (const [k, v] of map) {
        if (v.reset < now) map.delete(k);
      }
      if (map.size > 2000) {
        const overflow = map.size - 2000;
        let removed = 0;
        for (const k of map.keys()) {
          map.delete(k);
          removed += 1;
          if (removed >= overflow) break;
        }
      }
    }
    const entry = map.get(key) || { count: 0, reset: now + windowMs };
    if (entry.reset < now) {
      entry.count = 0;
      entry.reset = now + windowMs;
    }
    entry.count += 1;
    map.set(key, entry);
    return entry.count <= limit;
  }

  // Periodically prune expired sessions without keeping the Node event loop alive
  const sessionCleanupTimer = setInterval(() => {
    try {
      Promise.resolve(database.prepare("DELETE FROM sessions WHERE expires_at<=?").run(Date.now())).catch(() => {});
    } catch {
      // Ignore transient cleanup failures
    }
  }, 60 * 60 * 1000);
  if (typeof sessionCleanupTimer.unref === "function") sessionCleanupTimer.unref();

  // Compatibility helper for both SQLite and PostgreSQL where INSERT OR IGNORE isn't standard
  async function seedWhatsAppDefaultsSafe(gymId) {
    const now = nowIso();
    for (const a of DEFAULT_AUTOMATIONS) {
      const exists = await database.prepare("SELECT id FROM whatsapp_automations WHERE gym_id=? AND automation_key=?").get(gymId, a.key);
      if (!exists) {
        await database.prepare(`
          INSERT INTO whatsapp_automations(
            id,gym_id,automation_key,name,description,enabled,timing_label,timing_offset_hours,template_name,custom_body,updated_at
          ) VALUES(?,?,?,?,?,0,?,?,?,?,?)
        `).run(randomUUID(), gymId, a.key, a.name, a.description, a.timingLabel, a.timingOffsetHours, a.templateName, a.customBody, now);
      }
    }
    for (const t of DEFAULT_TEMPLATES) {
      const exists = await database.prepare("SELECT id FROM whatsapp_templates WHERE gym_id=? AND name=? AND language=?").get(gymId, t.name, "en");
      if (!exists) {
        await database.prepare(`
          INSERT INTO whatsapp_templates(id,gym_id,name,category,language,status,header_type,body_text,variables_json,updated_at)
          VALUES(?,?,?,?,?,'DRAFT',?,?,?,?)
        `).run(randomUUID(), gymId, t.name, t.category, "en", t.headerType, t.bodyText, JSON.stringify(t.variables), now);
      }
    }
  }

  // Security headers middleware
  app.use((req, res, next) => {
    const isProd = process.env.NODE_ENV === "production";
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(self), geolocation=(), microphone=()");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (isProd) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'self'",
      );
    } else {
      // Allow embedded preview iframes and Vite dev preamble outside production
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'self' https://*.google.com https://*.googleapis.com https://aistudio.google.com https://*.run.app",
      );
    }
    if (isSecureRequest(req)) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (req.path.startsWith("/api/") && req.path !== "/api/public/qr.svg") {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });

  // Scoped JSON body limits: larger limit only on state/setup/card routes; tight limit everywhere else
  const captureRawBody = (req, _res, buf) => { req.rawBody = buf; };
  const largeJsonParser = express.json({ limit: "25mb", verify: captureRawBody });
  const cardJsonParser = express.json({ limit: "8mb", verify: captureRawBody });
  const defaultJsonParser = express.json({ limit: "256kb", verify: captureRawBody });
  app.use((req, res, next) => {
    if (req.path === "/api/state" || req.path === "/api/setup") return largeJsonParser(req, res, next);
    if (req.path === "/api/whatsapp/membership-card" || req.path === "/api/member-payment-proof") return cardJsonParser(req, res, next);
    return defaultJsonParser(req, res, next);
  });

  // -------------------------------------------------------
  // Health & Setup
  // -------------------------------------------------------
  app.get("/api/health", async (_req, res) => {
    try {
      await database.prepare("SELECT 1 AS ok").get();
      res.json({ ok: true, service: "Black Demon Fitness", database: database.kind, version: 2 });
    } catch {
      res.status(503).json({ ok: false, service: "Black Demon Fitness", database: "unavailable", version: 2 });
    }
  });

  function getSetupGuard() {
    const setupToken = String(process.env.SETUP_TOKEN || "").trim();
    const allowUnauth = process.env.ALLOW_UNAUTHENTICATED_SETUP === "true";
    const blockedUnconfigured = process.env.NODE_ENV === "production" && !setupToken && !allowUnauth;
    return { setupToken, setupTokenRequired: Boolean(setupToken), blockedUnconfigured };
  }

  app.get("/api/setup-status", async (_req, res, next) => {
    try {
      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      const guard = getSetupGuard();
      res.json({
        setupRequired: !gym,
        gymName: gym?.name || "",
        setupTokenRequired: !gym && guard.setupTokenRequired,
        setupBlockedUnconfigured: !gym && guard.blockedUnconfigured,
      });
    } catch (err) { next(err); }
  });

  app.post("/api/setup", async (req, res, next) => {
    try {
      if (!isSameOrigin(req)) return res.status(403).json({ error: "Origin verification failed." });
      if (!checkRateLimit(authAttempts, `setup:${req.ip || "unknown"}`, 10, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many setup attempts. Please wait and try again." });
      }
      const guard = getSetupGuard();
      if (guard.blockedUnconfigured) {
        return res.status(503).json({
          error: "Initial setup is locked until SETUP_TOKEN is configured on the server.",
        });
      }
      if (guard.setupToken) {
        const provided = String(req.headers["x-setup-token"] || req.body?.setupToken || "").trim();
        const expectedBuf = Buffer.from(guard.setupToken, "utf8");
        const providedBuf = Buffer.from(provided, "utf8");
        const ok = expectedBuf.length > 0 && expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
        if (!ok) {
          return res.status(403).json({ error: "Invalid or missing setup token." });
        }
      }
      const data = req.body || {};
      if (!safeEmail(data.email)) return res.status(400).json({ error: "Enter a valid administrator email." });
      if (typeof data.name !== "string" || !data.name.trim() || data.name.length > 80) {
        return res.status(400).json({ error: "Enter the administrator's name." });
      }
      const gymName = typeof data.gymName === "string" ? data.gymName.trim().slice(0, 80) : "";
      if (!gymName) return res.status(400).json({ error: "Enter your gym name." });
      const phone = safeMobile(data.phone);
      if (phone === null) return res.status(400).json({ error: "Enter a valid mobile number (7–15 digits)." });
      const password = await hashPassword(data.password);
      const initialState = validateState(data.state || {
        version: 1,
        members: [],
        archivedMembers: [],
        attendance: [],
        payments: [],
        records: {},
        activity: [],
        settings: {},
      });
      const gymId = randomUUID();
      const user = { id: randomUUID(), gym_id: gymId, email: data.email.trim().toLowerCase(), name: data.name.trim(), phone, role: "admin" };

      await database.transaction(async () => {
        if (await database.prepare("SELECT id FROM gyms LIMIT 1").get()) {
          throw Object.assign(new Error("Initial setup has already been completed. Sign in instead."), { status: 409 });
        }
        const stamp = nowIso();
        await database.prepare("INSERT INTO gyms(id,name,created_at) VALUES(?,?,?)").run(gymId, gymName, stamp);
        await database.prepare(
          "INSERT INTO users(id,gym_id,email,name,phone,password_salt,password_hash,role,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ).run(user.id, gymId, user.email, user.name, phone || null, password.salt, password.hash, "admin", stamp);
        initialState.settings = { ...(initialState.settings || {}), gymName };
        await database.prepare("INSERT INTO app_state(gym_id,revision,payload,updated_at) VALUES(?,1,?,?)")
          .run(gymId, JSON.stringify(initialState), stamp);
        await audit(gymId, user.id, "Completed first-time gym setup");
      });

      await seedWhatsAppDefaultsSafe(gymId);
      const { csrf, sessionToken } = await createSession(req, res, user);
      res.status(201).json({
        user: publicUser({ ...user, gym_name: gymName }),
        csrf,
        sessionToken,
        revision: 1,
        state: scopedState(initialState, { ...user, gym_name: gymName }),
      });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Traditional Password Auth & Invitations
  // -------------------------------------------------------
  app.post("/api/login", async (req, res, next) => {
    try {
      if (!isSameOrigin(req)) return res.status(403).json({ error: "Origin verification failed." });
      const data = req.body || {};
      const email = String(data.email || "").trim().toLowerCase();
      const rawPhone = typeof data.phone === "string" ? data.phone.trim() : "";
      const phone = safeMobile(rawPhone);
      if (phone === null) {
        return res.status(400).json({ error: "Enter a valid mobile number (7–15 digits)." });
      }
      const clientIp = req.ip || "unknown";
      const ipEmailKey = `${clientIp}:${email}`;
      const ipKey = `ip:${clientIp}`;
      if (
        !checkRateLimit(loginAttempts, ipEmailKey, 8, 15 * 60 * 1000) ||
        !checkRateLimit(loginIpAttempts, ipKey, 30, 15 * 60 * 1000)
      ) {
        return res.status(429).json({ error: "Too many sign-in attempts from this network. Wait 15 minutes and try again." });
      }
      const user = await database.prepare("SELECT * FROM users WHERE email=? AND active=1 ORDER BY created_at LIMIT 1").get(email);
      const passwordOk = user
        ? await verifyPassword(data.password, user.password_salt, user.password_hash)
        : await verifyPassword(data.password, DUMMY_PASSWORD_SALT, DUMMY_PASSWORD_HASH).then(() => false);
      if (!user || !passwordOk) {
        if (user) {
          await audit(user.gym_id, user.id, "Failed password sign-in attempt");
        }
        return res.status(401).json({ error: "Email, mobile number, or password is incorrect." });
      }
      if (phone) {
        const storedNorm = normalizeMobile(user.phone);
        const enteredNorm = normalizeMobile(phone);
        if (storedNorm && enteredNorm !== storedNorm) {
          await audit(user.gym_id, user.id, "Failed sign-in attempt (mobile mismatch)");
          return res.status(401).json({ error: "Email, mobile number, or password is incorrect." });
        }
        if (!storedNorm) {
          await database.prepare("UPDATE users SET phone=? WHERE id=?").run(phone, user.id);
          user.phone = phone;
        }
      }
      loginAttempts.delete(ipEmailKey);
      const stateRow = await getStoredState(user.gym_id);
      await audit(user.gym_id, user.id, "Signed in with password");
      const { csrf, sessionToken } = await createSession(req, res, user);
      const gym = await database.prepare("SELECT name AS gym_name FROM gyms WHERE id=?").get(user.gym_id);
      res.json({
        user: publicUser({ ...user, gym_name: gym.gym_name }),
        csrf,
        sessionToken,
        revision: stateRow.revision,
        state: scopedState(stateRow.state, { ...user, gym_name: gym.gym_name }),
      });
    } catch (err) { next(err); }
  });

  app.post("/api/invites/accept", async (req, res, next) => {
    try {
      if (!isSameOrigin(req)) return res.status(403).json({ error: "Origin verification failed." });
      if (!checkRateLimit(authAttempts, `invite:${req.ip || "unknown"}`, 15, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many invitation attempts. Please wait and try again." });
      }
      const data = req.body || {};
      const rawInvite = typeof data.token === "string" ? data.token.trim() : "";
      if (rawInvite.length < 24 || rawInvite.length > 200) {
        return res.status(400).json({ error: "This invitation link is invalid or expired." });
      }
      const invite = await database.prepare(
        "SELECT * FROM invites WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?",
      ).get(tokenHash(rawInvite), Date.now());
      if (!invite) return res.status(400).json({ error: "This invitation link is invalid or expired." });
      if (typeof data.name !== "string" || !data.name.trim() || data.name.length > 80) {
        return res.status(400).json({ error: "Enter your name." });
      }
      const phone = safeMobile(data.phone);
      if (phone === null) return res.status(400).json({ error: "Enter a valid mobile number (7–15 digits)." });
      const password = await hashPassword(data.password);
      if (invite.role === "member") {
        const stateRow = await getStoredState(invite.gym_id);
        if (!stateRow.state.members.some((m) => m.id === invite.member_id)) {
          return res.status(400).json({ error: "The linked gym member record no longer exists." });
        }
      }
      const id = randomUUID();
      const stamp = nowIso();
      await database.transaction(async () => {
        const current = await database.prepare(
          "SELECT * FROM invites WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?",
        ).get(tokenHash(rawInvite), Date.now());
        if (!current) throw Object.assign(new Error("This invitation has already been used."), { status: 409 });
        if (await database.prepare("SELECT id FROM users WHERE gym_id=? AND email=?").get(invite.gym_id, invite.email)) {
          throw Object.assign(new Error("An account already uses this email."), { status: 409 });
        }
        await database.prepare(
          "INSERT INTO users(id,gym_id,email,name,phone,password_salt,password_hash,role,member_id,allowed_tabs,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        ).run(id, invite.gym_id, invite.email.toLowerCase(), data.name.trim(), phone || null, password.salt, password.hash, invite.role, invite.member_id, invite.allowed_tabs || null, stamp);
        await database.prepare("UPDATE invites SET accepted_at=? WHERE token_hash=?").run(stamp, tokenHash(rawInvite));
        await audit(invite.gym_id, id, `Accepted ${invite.role} invitation`);
      });
      const user = await database.prepare("SELECT u.*,g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.id=?").get(id);
      const { csrf, sessionToken } = await createSession(req, res, user);
      const stateRow = await getStoredState(user.gym_id);
      res.status(201).json({
        user: publicUser(user),
        csrf,
        sessionToken,
        revision: stateRow.revision,
        state: scopedState(stateRow.state, user),
      });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Google OAuth 2.0 (preserved PKCE + state + nonce)
  // -------------------------------------------------------
  function googleOAuthClient(req) {
    const cfg = googleConfig();
    const origin = new URL(requestOrigin(req));
    const callback = cfg.redirectUri ? new URL(cfg.redirectUri) : new URL("/auth/google/callback", origin);
    return new OAuth2Client({
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      redirectUri: callback.toString(),
    });
  }

  app.get("/api/auth/google/status", (_req, res) => {
    res.json({ configured: googleAuthConfigured() });
  });

  app.get("/auth/google", async (req, res) => {
    const redirectErr = (code) => res.redirect(303, `/login?google_error=${encodeURIComponent(code)}`);
    if (!googleAuthConfigured()) return redirectErr("google_unavailable");
    if (!(await database.prepare("SELECT id FROM gyms LIMIT 1").get())) return redirectErr("setup_required");
    const inviteToken = String(req.query.invite || "");
    let inviteTokenHash = null;
    if (inviteToken) {
      if (inviteToken.length < 24 || inviteToken.length > 200) return redirectErr("invite_invalid");
      const invite = await database.prepare("SELECT token_hash FROM invites WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?")
        .get(tokenHash(inviteToken), Date.now());
      if (!invite) return redirectErr("invite_invalid");
      inviteTokenHash = invite.token_hash;
    }
    try {
      const client = googleOAuthClient(req);
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const state = randomBytes(32).toString("base64url");
      const nonce = randomBytes(32).toString("base64url");
      await database.prepare("DELETE FROM google_oauth_states WHERE expires_at<=?").run(Date.now());
      await database.prepare(
        "INSERT INTO google_oauth_states(state_hash,nonce,code_verifier,invite_token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)",
      ).run(tokenHash(state), nonce, codeVerifier, inviteTokenHash, Date.now() + 10 * 60 * 1000, nowIso());
      const authUrl = client.generateAuthUrl({
        access_type: "online",
        prompt: "select_account",
        scope: ["openid", "email", "profile"],
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      appendSetCookie(res, `bdf_google_state=${encodeURIComponent(state)}; ${cookieAttrs(req, 600, "/auth/google")}`);
      res.redirect(302, authUrl);
    } catch {
      return redirectErr("google_unavailable");
    }
  });

  app.get("/auth/google/callback", async (req, res) => {
    const redirectErr = (code) => res.redirect(303, `/login?google_error=${encodeURIComponent(code)}`);
    const state = String(req.query.state || "");
    const cookies = parseCookies(req.headers.cookie);
    const cookieState = cookies.bdf_google_state || "";
    const stateRecord = state.length <= 200
      ? await database.prepare("SELECT * FROM google_oauth_states WHERE state_hash=? AND expires_at>?").get(tokenHash(state), Date.now())
      : null;
    appendSetCookie(res, `bdf_google_state=; ${cookieAttrs(req, 0, "/auth/google")}`);
    if (!stateRecord || !cookieState || state !== cookieState) return redirectErr("state_invalid");
    await database.prepare("DELETE FROM google_oauth_states WHERE state_hash=?").run(stateRecord.state_hash);
    if (!googleAuthConfigured()) return redirectErr("google_unavailable");
    if (req.query.error) return redirectErr("cancelled");
    const code = String(req.query.code || "");
    if (!code || code.length > 2048) return redirectErr("provider_failed");

    try {
      const cfg = googleConfig();
      const client = googleOAuthClient(req);
      const { tokens } = await client.getToken({ code, codeVerifier: stateRecord.code_verifier });
      if (!tokens.id_token) return redirectErr("identity_invalid");
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: cfg.clientId });
      const payload = ticket.getPayload();
      if (!payload || payload.nonce !== stateRecord.nonce || !payload.sub || !safeEmail(payload.email) || payload.email_verified !== true) {
        return redirectErr("identity_invalid");
      }
      const email = payload.email.trim().toLowerCase();
      const googleSub = payload.sub;
      const generatedPassword = stateRecord.invite_token_hash
        ? await hashPassword(randomBytes(32).toString("base64url"))
        : null;
      let user;
      await database.transaction(async () => {
        const linked = await database.prepare("SELECT u.*,g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.google_sub=?").get(googleSub);
        if (linked) {
          if (stateRecord.invite_token_hash) throw Object.assign(new Error("google_account_exists"), { status: 409 });
          if (linked.active !== 1) throw Object.assign(new Error("account_inactive"), { status: 403 });
          user = linked;
          return;
        }
        if (stateRecord.invite_token_hash) {
          const invite = await database.prepare("SELECT * FROM invites WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?")
            .get(stateRecord.invite_token_hash, Date.now());
          if (!invite) throw Object.assign(new Error("invite_invalid"), { status: 400 });
          if (invite.email.toLowerCase() !== email) throw Object.assign(new Error("invite_email_mismatch"), { status: 403 });
          if (await database.prepare("SELECT id FROM users WHERE gym_id=? AND email=?").get(invite.gym_id, email)) {
            throw Object.assign(new Error("google_account_exists"), { status: 409 });
          }
          const id = randomUUID();
          const stamp = nowIso();
          const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 80) : email.split("@")[0].slice(0, 80);
          await database.prepare(
            "INSERT INTO users(id,gym_id,email,name,password_salt,password_hash,role,member_id,allowed_tabs,google_sub,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
          ).run(id, invite.gym_id, email, name, generatedPassword.salt, generatedPassword.hash, invite.role, invite.member_id, invite.allowed_tabs || null, googleSub, stamp);
          await database.prepare("UPDATE invites SET accepted_at=? WHERE token_hash=?").run(stamp, stateRecord.invite_token_hash);
          await audit(invite.gym_id, id, `Accepted ${invite.role} invitation with Google`);
          user = await database.prepare("SELECT u.*,g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.id=?").get(id);
          return;
        }
        const matches = await database.prepare("SELECT u.*,g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.email=? ORDER BY u.created_at").all(email);
        if (!matches.length) throw Object.assign(new Error("invite_required"), { status: 403 });
        if (matches.length > 1) throw Object.assign(new Error("account_ambiguous"), { status: 409 });
        const account = matches[0];
        if (account.active !== 1) throw Object.assign(new Error("account_inactive"), { status: 403 });
        if (account.google_sub) throw Object.assign(new Error("google_account_exists"), { status: 409 });
        await database.prepare("UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL").run(googleSub, account.id);
        await audit(account.gym_id, account.id, "Signed in with Google");
        user = await database.prepare("SELECT u.*,g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.id=?").get(account.id);
      });
      await createSession(req, res, user);
      res.redirect(303, "/app");
    } catch (err) {
      const known = new Set(["google_account_exists", "account_inactive", "invite_invalid", "invite_email_mismatch", "invite_required", "account_ambiguous"]);
      return redirectErr(known.has(err.message) ? err.message : "provider_failed");
    }
  });

  // -------------------------------------------------------
  // WebAuthn / Passkeys (unauthenticated login routes)
  // -------------------------------------------------------
  app.post("/api/auth/webauthn/login/options", async (req, res, next) => {
    try {
      if (!checkRateLimit(authAttempts, `webauthn_opt:${req.ip || "unknown"}`, 30, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many passkey requests. Please wait and try again." });
      }
      const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : undefined;
      const options = await webAuthn.createLoginOptions({ email, originUrl: requestOrigin(req) });
      res.json(options);
    } catch (err) { next(err); }
  });

  app.post("/api/auth/webauthn/login/verify", async (req, res, next) => {
    try {
      if (!isSameOrigin(req)) return res.status(403).json({ error: "Origin verification failed." });
      if (!checkRateLimit(authAttempts, `webauthn_ver:${req.ip || "unknown"}`, 20, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many passkey verification attempts. Please wait and try again." });
      }
      const { user, credentialName } = await webAuthn.verifyLogin({
        responseBody: req.body?.credential || req.body?.response,
        originUrl: requestOrigin(req),
      });
      const stateRow = await getStoredState(user.gym_id);
      await audit(user.gym_id, user.id, `Signed in with passkey (${credentialName})`);
      const { csrf, sessionToken } = await createSession(req, res, user);
      res.json({
        user: publicUser(user),
        csrf,
        sessionToken,
        revision: stateRow.revision,
        state: scopedState(stateRow.state, user),
      });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Public Contact Form
  // -------------------------------------------------------
  app.post("/api/public/contact", async (req, res, next) => {
    try {
      const key = `contact:${req.ip || "unknown"}`;
      if (!checkRateLimit(contactAttempts, key, 6, 30 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many enquiries sent recently. Please try again later." });
      }
      const name = String(req.body?.name || "").trim().slice(0, 100);
      const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 254);
      const phone = String(req.body?.phone || "").trim().slice(0, 30);
      const gymName = String(req.body?.gymName || "").trim().slice(0, 100);
      const message = String(req.body?.message || "").trim().slice(0, 2000);
      const consentAccepted = req.body?.consentAccepted === true;
      if (!name || !safeEmail(email) || message.length < 10) {
        return res.status(400).json({ error: "Please provide your name, a valid email, and a short message." });
      }
      if (!consentAccepted) {
        return res.status(400).json({ error: "Please accept the privacy notice before submitting." });
      }
      const stamp = nowIso();
      await database.prepare(
        "INSERT INTO contact_enquiries(id,name,email,phone,gym_name,message,created_at) VALUES(?,?,?,?,?,?,?)",
      ).run(randomUUID(), name, email, phone, gymName, message, stamp);

      // Also surface inside the gym's Inquiries tab for immediate follow-up
      const gym = await database.prepare("SELECT id FROM gyms ORDER BY created_at LIMIT 1").get();
      if (gym) {
        let updatedRev = 0;
        await database.transaction(async () => {
          const stored = await getStoredState(gym.id);
          const nextState = structuredClone(stored.state);
          const noticeVersion = String(nextState.settings?.privacyNoticeVersion || "2026-12").slice(0, 32);
          nextState.records = nextState.records || {};
          const existing = Array.isArray(nextState.records.enquiries) ? nextState.records.enquiries : [];
          nextState.records.enquiries = [
            {
              id: `inq_${randomUUID().slice(0, 12)}`,
              name: name.slice(0, 80),
              phone,
              email,
              source: "Website Contact",
              status: "New",
              followUpDate: dateForGym(),
              planInterest: "",
              reason: "",
              notes: `${gymName ? `Gym: ${gymName} · ` : ""}${message}`.slice(0, 500),
              consentAccepted: true,
              consentAt: stamp,
              consentVersion: noticeVersion,
              createdAt: stamp,
            },
            ...existing,
          ].slice(0, 5000);
          nextState.activity = [
            { id: randomUUID(), type: "enquiry", summary: `New website contact from ${name}`, actor: "Website", role: "public", at: stamp },
            ...(nextState.activity || []).slice(0, 499),
          ];
          const rev = stored.revision + 1;
          await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
            .run(rev, JSON.stringify(validateState(nextState)), stamp, gym.id, stored.revision);
          updatedRev = rev;
        }).catch(() => {});
        if (updatedRev) broadcastState(gym.id, updatedRev, "public-contact");
      }

      res.status(201).json({ ok: true, message: "Thank you! Your enquiry has been recorded." });
    } catch (err) { next(err); }
  });

  // Public Online Join & Free Trial Info (non-sensitive display fields only)
  const DEFAULT_PUBLIC_PLANS = [
    {
      id: "plan_monthly",
      name: "Monthly",
      durationMonths: 1,
      fee: 1500,
      subtitle: "Full floor access",
      description: "Flexible 30-day access to strength, cardio, and free weights.",
      features: ["Full gym floor & free weights", "Cardio & functional zone", "Locker room & QR check-in"],
      featured: false,
    },
    {
      id: "plan_quarterly",
      name: "Quarterly",
      durationMonths: 3,
      fee: 4000,
      subtitle: "Most popular · Save 11%",
      description: "90-day commitment built for measurable strength progression.",
      features: ["Everything in Monthly", "1-on-1 onboarding assessment", "Starter workout split & tracking", "2 single-use guest passes"],
      featured: true,
    },
    {
      id: "plan_halfyear",
      name: "Half-Yearly",
      durationMonths: 6,
      fee: 7500,
      subtitle: "Serious transformation",
      description: "Six months of coached momentum and priority class slots.",
      features: ["Everything in Quarterly", "Monthly body-composition review", "Membership freeze flexibility", "Priority group class booking"],
      featured: false,
    },
    {
      id: "plan_yearly",
      name: "Annual",
      durationMonths: 12,
      fee: 13500,
      subtitle: "Best value year-round",
      description: "Lowest monthly rate with year-round accountability.",
      features: ["Everything in Half-Yearly", "Unlimited PR & progress tracking", "Up to 30 days plan freeze", "Guest pass perks all year"],
      featured: false,
    },
  ];

  function normalizePublicFeatures(raw) {
    if (Array.isArray(raw)) {
      return raw
        .map((item) => String(item ?? "").trim().slice(0, 90))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (typeof raw === "string") {
      return raw
        .split(/[\n\r;•]+/)
        .map((item) => item.trim().slice(0, 90))
        .filter(Boolean)
        .slice(0, 10);
    }
    return [];
  }

  function sanitizeDataImage(raw, maxLen = 400000) {
    if (typeof raw !== "string") return "";
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+=*$/i.test(raw)) return "";
    return raw.length <= maxLen ? raw : "";
  }

  function verifyRasterProofDataUrl(raw, maxLen = 450000) {
    const clean = sanitizeDataImage(raw, maxLen);
    if (!clean) return "";
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(clean);
    if (!match) return "";
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (buf.length < 16) return "";
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
    const isWebp =
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP";
    if ((mime === "jpeg" || mime === "jpg") && isJpeg) return clean;
    if (mime === "png" && isPng) return clean;
    if (mime === "webp" && isWebp) return clean;
    return "";
  }

  function safeHttpUrl(raw) {
    const trimmed = String(raw || "").trim().slice(0, 240);
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : "";
    } catch {
      return "";
    }
  }

  function normalizePublicAddOns(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((a) => a && a.active !== false && typeof a.name === "string" && a.name.trim())
      .slice(0, 12)
      .map((a, idx) => ({
        id: String(a.id || `addon_${idx + 1}`).slice(0, 64),
        name: String(a.name).trim().slice(0, 60),
        price: Math.max(0, Number(a.price || 0) || 0),
        billing: a.billing === "one-time" ? "one-time" : "monthly",
        description: String(a.description || "").trim().slice(0, 120),
        active: true,
      }));
  }

  app.get("/api/public/join-info", async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) {
        return res.json({
          gymName: "Black Demon Fitness",
          plans: DEFAULT_PUBLIC_PLANS,
          addOns: [],
          branches: ["Main Branch"],
        });
      }
      const stored = await getStoredState(gym.id);
      const s = stored.state.settings || {};
      const rawPlans = Array.isArray(stored.state.records?.plans) ? stored.state.records.plans : [];
      const plans = rawPlans.length
        ? rawPlans.slice(0, 20).map((p, idx) => ({
            id: String(p.id || `plan_${idx + 1}`).slice(0, 64),
            name: String(p.name || "Plan").slice(0, 60),
            durationMonths: Math.max(1, Math.min(60, Number(p.durationMonths || 1) || 1)),
            fee: Math.max(0, Number(p.fee || 0) || 0),
            originalFee: Number(p.originalFee || 0) > Number(p.fee || 0) ? Number(p.originalFee) : 0,
            promoLabel: String(p.promoLabel || "").trim().slice(0, 48),
            promoEndsAt: /^\d{4}-\d{2}-\d{2}$/.test(String(p.promoEndsAt || "")) ? String(p.promoEndsAt) : "",
            subtitle: String(p.subtitle || "").trim().slice(0, 80),
            description: String(p.description || "").trim().slice(0, 220),
            features: normalizePublicFeatures(p.features),
            featured: Boolean(p.featured),
          }))
        : DEFAULT_PUBLIC_PLANS;
      const addOns = normalizePublicAddOns(stored.state.records?.planAddOns);
      const branches = Array.isArray(s.branches) && s.branches.length
        ? s.branches.map((b) => String(b).slice(0, 60))
        : ["Main Branch"];
      res.json({
        gymName: String(s.name || s.gymName || gym.name).slice(0, 80),
        logo: sanitizeDataImage(s.logo, 400000),
        description: String(s.description || "").slice(0, 220),
        address: String(s.address || "").slice(0, 200),
        phone: String(s.phone || "").slice(0, 30),
        whatsappNumber: String(s.whatsappNumber || s.phone || "").slice(0, 30),
        gymTimings: String(s.gymTimings || "6 AM – 10 PM").slice(0, 80),
        renewalOffer: String(s.renewalOffer || "").slice(0, 140),
        referralBonus: String(s.referralBonus || "").slice(0, 140),
        instagram: safeHttpUrl(s.instagram),
        facebook: safeHttpUrl(s.facebook),
        youtube: safeHttpUrl(s.youtube),
        googleReviewUrl: safeHttpUrl(s.googleReviewUrl),
        privacyContactName: String(s.privacyContactName || s.owner || "").slice(0, 80),
        privacyContactEmail: s.privacyContactEmail && safeEmail(String(s.privacyContactEmail))
          ? String(s.privacyContactEmail).slice(0, 254)
          : (s.email && safeEmail(String(s.email)) ? String(s.email).slice(0, 254) : ""),
        privacyContactPhone: String(s.privacyContactPhone || s.phone || "").slice(0, 30),
        dataRetentionMonths: Math.max(6, Math.min(120, Math.round(Number(s.dataRetentionMonths || 24)))),
        privacyNoticeVersion: String(s.privacyNoticeVersion || "2027-01").slice(0, 32),
        preErasureNoticeHours: Math.max(48, Math.min(720, Math.round(Number(s.preErasureNoticeHours || 48)))),
        dpdpAuditRetentionDays: Math.max(365, Math.min(3650, Math.round(Number(s.dpdpAuditRetentionDays || 365)))),
        consentManagerContactUrl: safeHttpUrl(s.consentManagerContactUrl),
        guardianOtpAvailable: isEmailConfigured(),
        plans,
        addOns,
        branches,
      });
    } catch (err) { next(err); }
  });

  // Public Transformations & Coach Spotlight (non-sensitive display fields only)
  app.get("/api/public/showcase", async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) return res.json({ gymName: "Black Demon Fitness", transformations: [], coaches: [] });
      const stored = await getStoredState(gym.id);
      const s = stored.state.settings || {};
      const rawTrans = Array.isArray(stored.state.records?.transformations) ? stored.state.records.transformations : [];
      const rawCoaches = Array.isArray(stored.state.records?.coaches) ? stored.state.records.coaches : [];
      const transformations = rawTrans.slice(0, 16).map((t, idx) => ({
        id: String(t.id || `tr_${idx + 1}`).slice(0, 64),
        name: String(t.name || "Member").trim().slice(0, 60),
        goal: String(t.goal || "Transformation").trim().slice(0, 60),
        duration: String(t.duration || "").trim().slice(0, 40),
        quote: String(t.quote || "").trim().slice(0, 200),
        coachName: String(t.coachName || "").trim().slice(0, 60),
        beforePhoto: sanitizeDataImage(t.beforePhoto, 360000),
        afterPhoto: sanitizeDataImage(t.afterPhoto, 360000),
      }));
      const coaches = rawCoaches.slice(0, 16).map((c, idx) => ({
        id: String(c.id || `ch_${idx + 1}`).slice(0, 64),
        name: String(c.name || "Coach").trim().slice(0, 60),
        role: String(c.role || "Performance Coach").trim().slice(0, 60),
        specialties: Array.isArray(c.specialties)
          ? c.specialties.map((x) => String(x || "").trim().slice(0, 32)).filter(Boolean).slice(0, 5)
          : String(c.specialties || "").split(/[,;]+/).map((x) => x.trim().slice(0, 32)).filter(Boolean).slice(0, 5),
        experience: String(c.experience || "").trim().slice(0, 40),
        bio: String(c.bio || "").trim().slice(0, 200),
        availability: String(c.availability || "").trim().slice(0, 60),
        photo: sanitizeDataImage(c.photo, 360000),
      }));
      res.json({
        gymName: String(s.name || s.gymName || gym.name).slice(0, 80),
        transformations,
        coaches,
      });
    } catch (err) { next(err); }
  });

  // Public Weekly Class Timetable (aggregate seat counts only, zero PII)
  app.get("/api/public/classes", async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) return res.json({ gymName: "Black Demon Fitness", date: dateForGym(), classes: [] });
      const stored = await getStoredState(gym.id);
      const s = stored.state.settings || {};
      const date = dateForGym();
      const rawClasses = Array.isArray(stored.state.records?.classes) ? stored.state.records.classes : [];
      const rawBookings = Array.isArray(stored.state.records?.classBookings) ? stored.state.records.classBookings : [];
      const todayBookings = rawBookings.filter((b) => b && b.date === date);
      const classes = rawClasses.slice(0, 60).map((c) => {
        const forClass = todayBookings.filter((b) => b.classId === c.id);
        const bookedCount = forClass.filter((b) => b.status !== "Waitlisted").length;
        const waitlistCount = forClass.filter((b) => b.status === "Waitlisted").length;
        return {
          id: String(c.id || "").slice(0, 64),
          name: String(c.name || "Class").slice(0, 60),
          day: String(c.day || "Daily").slice(0, 16),
          time: String(c.time || "").slice(0, 24),
          trainer: String(c.trainer || "Coach").slice(0, 60),
          capacity: Math.max(1, Math.min(200, Number(c.capacity || 20) || 20)),
          bookedCount,
          waitlistCount,
        };
      });
      res.json({
        gymName: String(s.name || s.gymName || gym.name).slice(0, 80),
        date,
        classes,
      });
    } catch (err) { next(err); }
  });

  app.post("/api/public/join", async (req, res, next) => {
    try {
      const key = `join:${req.ip || "unknown"}`;
      if (!checkRateLimit(contactAttempts, key, 8, 30 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many submissions recently. Please try again in a few minutes." });
      }
      const data = req.body || {};
      const type = data.type === "join" ? "join" : "trial";
      const name = String(data.name || "").trim().slice(0, 80);
      const phone = String(data.phone || "").trim().slice(0, 24);
      const phoneDigits = phone.replace(/\D/g, "");
      const email = String(data.email || "").trim().toLowerCase().slice(0, 254);
      const plan = String(data.plan || "").trim().slice(0, 60);
      const branch = String(data.branch || "").trim().slice(0, 60);
      const preferredDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.preferredDate || ""))
        ? String(data.preferredDate)
        : dateForGym();
      const notes = String(data.notes || "").trim().slice(0, 500);
      const consentAccepted = data.consentAccepted === true;
      const isMinor = Boolean(data.isMinor);
      const guardianName = String(data.guardianName || "").trim().slice(0, 80);
      const guardianPhone = String(data.guardianPhone || "").trim().slice(0, 24);
      const guardianEmail = String(data.guardianEmail || "").trim().toLowerCase().slice(0, 254);
      const guardianVerificationToken = String(data.guardianVerificationToken || "").trim().slice(0, 128);
      const guardianConsentConfirmed = data.guardianConsentConfirmed === true;

      if (!name || name.length < 2) return res.status(400).json({ error: "Please enter your full name." });
      if (phoneDigits.length < 7 || phoneDigits.length > 15) {
        return res.status(400).json({ error: "Please enter a valid phone / WhatsApp number." });
      }
      if (email && !safeEmail(email)) {
        return res.status(400).json({ error: "Please enter a valid email address or leave it blank." });
      }
      if (guardianEmail && !safeEmail(guardianEmail)) {
        return res.status(400).json({ error: "Please enter a valid guardian email address or leave it blank." });
      }
      if (!consentAccepted) {
        return res.status(400).json({ error: "Please accept the privacy notice to submit your request." });
      }
      if (isMinor && (!guardianName || guardianName.length < 2 || !guardianConsentConfirmed)) {
        return res.status(400).json({ error: "For members under 18, parent/guardian name and consent confirmation are required." });
      }

      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) {
        return res.status(503).json({ error: "This gym has not completed initial setup yet." });
      }

      const stamp = nowIso();
      let guardianVerificationMethod = isMinor ? "pending_in_person" : "";
      let guardianVerifiedAt = "";
      if (isMinor && guardianVerificationToken) {
        const guardianTokenHash = tokenHash(guardianVerificationToken);
        const verif = await database
          .prepare("SELECT * FROM guardian_verifications WHERE gym_id=? AND verification_token_hash=? AND consumed_at IS NULL")
          .get(gym.id, guardianTokenHash);
        if (
          verif &&
          verif.verified_at &&
          Number(verif.expires_at) > Date.now() - 30 * 60_000 &&
          (!guardianEmail || verif.guardian_email === guardianEmail)
        ) {
          const consumed = await database
            .prepare("UPDATE guardian_verifications SET consumed_at=? WHERE id=? AND consumed_at IS NULL")
            .run(stamp, verif.id);
          if (Number(consumed?.changes) === 1) {
            guardianVerificationMethod = "otp";
            guardianVerifiedAt = verif.verified_at;
          }
        }
      }

      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(gym.id);
        const nextState = structuredClone(stored.state);
        const noticeVersion = String(nextState.settings?.privacyNoticeVersion || "2027-01").slice(0, 32);
        nextState.records = nextState.records || {};
        if (type === "join") {
          const currentReqs = Array.isArray(nextState.records.joinRequests) ? nextState.records.joinRequests : [];
          nextState.records.joinRequests = [
            {
              id: `jr_${randomUUID().slice(0, 12)}`,
              name,
              phone,
              email,
              plan: plan || "Monthly",
              branch: branch || "Main Branch",
              preferredDate,
              notes,
              consentAccepted: true,
              consentAt: stamp,
              consentVersion: noticeVersion,
              isMinor,
              guardianName: isMinor ? guardianName : "",
              guardianPhone: isMinor ? guardianPhone : "",
              guardianEmail: isMinor ? guardianEmail : "",
              guardianConsentConfirmed: isMinor ? true : false,
              guardianConsentAt: isMinor ? stamp : "",
              guardianVerificationMethod: isMinor ? guardianVerificationMethod : "",
              guardianVerifiedAt: isMinor ? guardianVerifiedAt : "",
              source: "Online Join Page",
              createdAt: stamp,
            },
            ...currentReqs,
          ].slice(0, 500);
          nextState.activity = [
            { id: randomUUID(), type: "join_request", summary: `New online join request from ${name}${plan ? ` (${plan})` : ""}`, actor: "Online Join", role: "public", at: stamp },
            ...(nextState.activity || []).slice(0, 499),
          ];
        } else {
          const currentInq = Array.isArray(nextState.records.enquiries) ? nextState.records.enquiries : [];
          nextState.records.enquiries = [
            {
              id: `inq_${randomUUID().slice(0, 12)}`,
              name,
              phone,
              email,
              source: "Online Join Page",
              status: "Trial",
              followUpDate: preferredDate,
              planInterest: plan,
              reason: "",
              notes: `${branch ? `Branch: ${branch} · ` : ""}${isMinor ? `Minor (Guardian: ${guardianName}) · ` : ""}Free trial requested${notes ? ` — ${notes}` : ""}`.slice(0, 500),
              consentAccepted: true,
              consentAt: stamp,
              consentVersion: noticeVersion,
              isMinor,
              guardianName: isMinor ? guardianName : "",
              guardianPhone: isMinor ? guardianPhone : "",
              guardianConsentConfirmed: isMinor ? true : false,
              createdAt: stamp,
            },
            ...currentInq,
          ].slice(0, 5000);
          nextState.activity = [
            { id: randomUUID(), type: "enquiry", summary: `New free trial booking from ${name}${plan ? ` (${plan})` : ""}`, actor: "Online Join", role: "public", at: stamp },
            ...(nextState.activity || []).slice(0, 499),
          ];
        }
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, gym.id, stored.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(gym.id, updatedRev, "public-join");

      res.status(201).json({
        ok: true,
        type,
        message:
          type === "join"
            ? "Your membership request has been sent! Our front desk will confirm shortly."
            : "Your free trial request is confirmed! Our team will contact you soon.",
      });
    } catch (err) { next(err); }
  });

  // Public star-rating Google Review Router: 4–5★ → Google Review link, 1–3★ → private feedback in Engage
  app.post("/api/public/review", async (req, res, next) => {
    try {
      const key = `review:${req.ip || "unknown"}`;
      if (!checkRateLimit(contactAttempts, key, 10, 30 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many submissions recently. Please try again in a few minutes." });
      }
      const data = req.body || {};
      const stars = Number(data.stars);
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
        return res.status(400).json({ error: "Please select a rating between 1 and 5 stars." });
      }

      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) {
        return res.status(503).json({ error: "This gym has not completed initial setup yet." });
      }

      if (stars >= 4) {
        const stored = await getStoredState(gym.id);
        const googleReviewUrl = safeHttpUrl(stored.state.settings?.googleReviewUrl);
        return res.status(200).json({
          ok: true,
          routedTo: "google",
          googleReviewUrl,
          message: googleReviewUrl
            ? "Thank you! Redirecting you to Google Reviews."
            : "Thank you for rating us! We appreciate your support.",
        });
      }

      const rawName = String(data.memberName || "").trim().slice(0, 80);
      const memberName = rawName || "Anonymous";
      const phone = String(data.phone || "").trim().slice(0, 24);
      const comment = String(data.comment || "").trim().slice(0, 1000);
      const providedPii = Boolean((rawName && rawName.toLowerCase() !== "anonymous") || phone);
      const consentAccepted = data.consentAccepted === true;
      if (comment.length < 3) {
        return res.status(400).json({ error: "Please share a few words so we can improve." });
      }
      if (providedPii && !consentAccepted) {
        return res.status(400).json({ error: "Please accept the privacy notice when sharing your name or phone number." });
      }

      const reviewSource = data.source === "Member Portal" ? "Member Portal" : "Counter QR";
      const reviewActor = reviewSource === "Member Portal" ? "Member Portal" : "Review QR";
      const stamp = nowIso();
      const reviewDate = dateForGym();
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(gym.id);
        const nextState = structuredClone(stored.state);
        const noticeVersion = String(nextState.settings?.privacyNoticeVersion || "2026-12").slice(0, 32);
        nextState.records = nextState.records || {};
        const currentReviews = Array.isArray(nextState.records.reviews) ? nextState.records.reviews : [];
        nextState.records.reviews = [
          {
            id: `rev_${randomUUID().slice(0, 12)}`,
            memberName,
            phone,
            stars,
            comment,
            source: reviewSource,
            consentAccepted: providedPii ? true : undefined,
            consentAt: providedPii ? stamp : undefined,
            consentVersion: providedPii ? noticeVersion : undefined,
            date: reviewDate,
            createdAt: stamp,
          },
          ...currentReviews,
        ].slice(0, 500);
        nextState.activity = [
          {
            id: randomUUID(),
            type: "review_feedback",
            summary: `Private ${stars}-star feedback from ${memberName}`,
            actor: reviewActor,
            role: "public",
            at: stamp,
          },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, gym.id, stored.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(gym.id, updatedRev, "public-review");

      return res.status(201).json({
        ok: true,
        routedTo: "private",
        message: "Thank you — your feedback was sent privately to the gym owner.",
      });
    } catch (err) { next(err); }
  });

  // Allowlisted public QR code generator so each Counter QR card points to its true URL
  const ALLOWED_QR_PATHS = new Set([
    "/join",
    "/review",
    "/contact",
    "/app?checkin=1",
    "/app?checkin=1&gate=1",
    "/?corner=1",
    "/app?staffCheckin=1",
  ]);
  app.get("/api/public/qr.svg", async (req, res, next) => {
    try {
      const targetPath = String(req.query.path || "/join");
      if (!ALLOWED_QR_PATHS.has(targetPath)) {
        return res.status(400).json({ error: "Unsupported QR destination." });
      }
      const qrUrl = `${requestOrigin(req)}${targetPath}`;
      const svg = await QRCode.toString(qrUrl, {
        type: "svg",
        errorCorrectionLevel: "H",
        margin: 2,
        width: 420,
        color: { dark: "#090909", light: "#FFFFFF" },
      });
      res.setHeader("Cache-Control", "public, max-age=300");
      res.type("image/svg+xml").send(svg);
    } catch (err) { next(err); }
  });

  function extractAttendanceHour(entry, timeZone) {
    if (typeof entry?.time === "string") {
      const m = entry.time.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
      if (m) {
        let h = Number(m[1]);
        const meridiem = (m[3] || "").toLowerCase();
        if (meridiem === "pm" && h < 12) h += 12;
        if (meridiem === "am" && h === 12) h = 0;
        if (h >= 0 && h <= 23) return h;
      }
    }
    const raw = entry?.checkIn || entry?.createdAt;
    if (typeof raw === "string" && !raw.endsWith("T00:00:00.000Z")) {
      const dt = new Date(raw);
      if (!Number.isNaN(dt.getTime())) {
        try {
          const hourStr = new Intl.DateTimeFormat("en-US", {
            timeZone: timeZone || "Asia/Kolkata",
            hour: "numeric",
            hour12: false,
          }).format(dt);
          const h = Number(hourStr);
          if (Number.isFinite(h)) return h === 24 ? 0 : h;
        } catch {
          return dt.getHours();
        }
      }
    }
    return null;
  }

  function addIsoDays(isoDate, days) {
    const dt = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return dateForGym();
    dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
    return dt.toISOString().slice(0, 10);
  }

  function diffIsoDays(startIso, endIso) {
    const a = new Date(`${String(startIso).slice(0, 10)}T00:00:00Z`).getTime();
    const b = new Date(`${String(endIso).slice(0, 10)}T00:00:00Z`).getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) return 0;
    return Math.round((b - a) / 86_400_000);
  }

  function computeCrowdStatus(fullState) {
    const s = fullState?.settings || {};
    const timeZone = s.timeZone || "Asia/Kolkata";
    const capacity = boundedInt(s.floorCapacity, 35, 5, 500);
    const windowMinutes = boundedInt(s.crowdWindowMinutes, 75, 15, 240);
    const attendance = Array.isArray(fullState?.attendance) ? fullState.attendance : [];
    const nowMs = Date.now();
    const cutoffMs = nowMs - windowMinutes * 60 * 1000;
    const today = dateForGym(new Date(nowMs));
    const thirtyDaysAgo = addIsoDays(today, -29);

    const activeMembers = new Set();
    let todayTotal = 0;
    const slots = [
      { hour: 6, label: "6A" },
      { hour: 8, label: "8A" },
      { hour: 10, label: "10A" },
      { hour: 12, label: "12P" },
      { hour: 14, label: "2P" },
      { hour: 16, label: "4P" },
      { hour: 18, label: "6P" },
      { hour: 20, label: "8P" },
      { hour: 21, label: "9P" },
    ];
    const bucketSums = new Map(slots.map((sl) => [sl.hour, 0]));
    const bucketToday = new Map(slots.map((sl) => [sl.hour, 0]));
    const distinctHistoryDays = new Set();

    const nearestSlot = (h) => {
      let best = slots[0].hour;
      let bestDiff = 99;
      for (const sl of slots) {
        const d = Math.abs(sl.hour - h);
        if (d < bestDiff) { best = sl.hour; bestDiff = d; }
      }
      return best;
    };

    for (const entry of attendance) {
      if (!entry || typeof entry.date !== "string") continue;
      if (entry.date === today) todayTotal += 1;
      const rawTs = entry.checkIn || entry.createdAt;
      if (typeof rawTs === "string" && !rawTs.endsWith("T00:00:00.000Z")) {
        const tsMs = Date.parse(rawTs);
        if (!Number.isNaN(tsMs) && tsMs >= cutoffMs && tsMs <= nowMs + 60_000) {
          activeMembers.add(entry.memberId);
        }
      }
      if (entry.date >= thirtyDaysAgo && entry.date <= today) {
        distinctHistoryDays.add(entry.date);
        const h = extractAttendanceHour(entry, timeZone);
        if (h !== null) {
          const slotHour = nearestSlot(h);
          bucketSums.set(slotHour, (bucketSums.get(slotHour) || 0) + 1);
          if (entry.date === today) {
            bucketToday.set(slotHour, (bucketToday.get(slotHour) || 0) + 1);
          }
        }
      }
    }

    const dayDivisor = Math.max(1, distinctHistoryDays.size);
    const activeCount = activeMembers.size;
    const occupancyPct = Math.min(100, Math.round((activeCount / capacity) * 100));
    const status = occupancyPct > 75 ? "Busy" : occupancyPct > 40 ? "Moderate" : "Quiet";

    const hourly = slots.map((sl) => ({
      hour: sl.hour,
      label: sl.label,
      avg: Math.round(((bucketSums.get(sl.hour) || 0) / dayDivisor) * 10) / 10,
      today: bucketToday.get(sl.hour) || 0,
    }));

    return {
      status,
      occupancyPct,
      activeCount,
      capacity,
      windowMinutes,
      todayTotal,
      hourly,
      updatedAt: nowIso(),
    };
  }

  // Public aggregate-only Live Floor Crowd Meter (zero PII)
  app.get("/api/public/crowd-status", async (_req, res, next) => {
    try {
      const gym = await database.prepare("SELECT id FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) {
        return res.json(computeCrowdStatus({ settings: {}, attendance: [] }));
      }
      const stored = await getStoredState(gym.id);
      res.setHeader("Cache-Control", "public, max-age=30");
      res.json(computeCrowdStatus(stored.state));
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // PhonePe Webhook (external server-to-server)
  // -------------------------------------------------------
  async function reconcilePhonePeOrder(merchantOrderId, providerStatus) {
    const order = await database.prepare("SELECT * FROM phonepe_orders WHERE merchant_order_id=?").get(merchantOrderId);
    if (!order) throw Object.assign(new Error("PhonePe payment order not found."), { status: 404 });
    if (order.status !== "pending") return order;
    const gatewayState = String(providerStatus.state || "").toUpperCase();
    if (gatewayState === "COMPLETED") {
      if (Number(providerStatus.amount) !== Number(order.amount)) {
        throw Object.assign(new Error("PhonePe payment amount does not match the gym payment order."), { status: 503 });
      }
      let updatedRevision = 0;
      await database.transaction(async () => {
        const currentOrder = await database.prepare("SELECT * FROM phonepe_orders WHERE merchant_order_id=?").get(merchantOrderId);
        if (!currentOrder || currentOrder.status !== "pending") return;
        const stored = await getStoredState(currentOrder.gym_id);
        const member = [...stored.state.members, ...(stored.state.archivedMembers || [])].find((e) => e.id === currentOrder.member_id);
        if (!member) throw Object.assign(new Error("Linked member no longer exists."), { status: 503 });
        const completed = Array.isArray(providerStatus.paymentDetails)
          ? providerStatus.paymentDetails.find((d) => String(d.state || "").toUpperCase() === "COMPLETED") || providerStatus.paymentDetails[0]
          : null;
        const paymentMode = String(completed?.paymentMode || "").toUpperCase();
        const method = paymentMode.startsWith("UPI") ? "UPI" : paymentMode === "CARD" ? "Card" : paymentMode === "NET_BANKING" ? "Bank transfer" : "Other";
        const ref = String(completed?.transactionId || merchantOrderId).slice(0, 70);
        const nextState = structuredClone(stored.state);
        const paymentDate = dateForGym();
        const memberDues = nextState.payments.filter((e) => e.memberId === currentOrder.member_id && String(e.status || "").toLowerCase() === "due");
        const duePaise = Math.round(memberDues.reduce((sum, e) => sum + Number(e.amount), 0) * 100);
        let paymentRecordId = randomUUID();
        if (memberDues.length && duePaise === Number(currentOrder.amount)) {
          const dueIds = new Set(memberDues.map((e) => e.id));
          nextState.payments = nextState.payments.map((e) => dueIds.has(e.id) ? { ...e, date: paymentDate, status: "paid", method, note: `${e.note ? `${e.note} · ` : ""}PhonePe ${ref}`.slice(0, 100) } : e);
          paymentRecordId = memberDues[0].id;
        } else {
          nextState.payments.push({ id: paymentRecordId, memberId: currentOrder.member_id, date: paymentDate, amount: Number(currentOrder.amount) / 100, status: "paid", method, note: `PhonePe payment ${ref}` });
        }
        nextState.activity.unshift({ id: randomUUID(), text: `PhonePe confirmed ₹${Number(currentOrder.amount) / 100} payment for ${member.name}`, at: nowIso() });
        nextState.activity = nextState.activity.slice(0, 500);
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), nowIso(), currentOrder.gym_id, stored.revision);
        await database.prepare("UPDATE phonepe_orders SET status='completed',payment_record_id=?,updated_at=? WHERE merchant_order_id=? AND status='pending'")
          .run(paymentRecordId, nowIso(), merchantOrderId);
        await audit(currentOrder.gym_id, null, "PhonePe confirmed a membership payment");
        updatedRevision = rev;
      });
      if (updatedRevision) broadcastState(order.gym_id, updatedRevision, "phonepe");
    } else if (["FAILED", "EXPIRED", "CANCELLED"].includes(gatewayState)) {
      await database.prepare("UPDATE phonepe_orders SET status='failed',updated_at=? WHERE merchant_order_id=? AND status='pending'")
        .run(nowIso(), merchantOrderId);
    }
    return database.prepare("SELECT * FROM phonepe_orders WHERE merchant_order_id=?").get(merchantOrderId);
  }

  app.post("/api/payments/phonepe/webhook", async (req, res, next) => {
    try {
      if (!checkRateLimit(webhookAttempts, `phonepe:${req.ip || "unknown"}`, 60, 60_000)) {
        return res.status(429).json({ error: "Too many webhook requests." });
      }
      if (!phonePe.isConfigured()) return res.status(503).json({ error: "PhonePe webhook credentials are not configured." });
      if (!phonePe.verifyWebhookAuthorization(req.headers.authorization)) return res.status(401).json({ error: "PhonePe webhook authorization failed." });
      const merchantOrderId = req.body?.payload?.merchantOrderId;
      if (typeof merchantOrderId !== "string" || merchantOrderId.length > 100) {
        return res.status(400).json({ error: "Missing valid merchantOrderId." });
      }
      if (!(await database.prepare("SELECT merchant_order_id FROM phonepe_orders WHERE merchant_order_id=?").get(merchantOrderId))) {
        return res.status(404).json({ error: "PhonePe order not found." });
      }
      const providerStatus = await phonePe.getOrderStatus(merchantOrderId);
      const order = await reconcilePhonePeOrder(merchantOrderId, providerStatus);
      res.json({ ok: true, status: order.status });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Meta WhatsApp Cloud API Webhook (GET verify + POST events)
  // -------------------------------------------------------
  app.get("/api/whatsapp/webhook", async (req, res) => {
    const mode = req.query["hub.mode"];
    const token = String(req.query["hub.verify_token"] || "");
    const challenge = String(req.query["hub.challenge"] || "");
    const envToken = envWhatsAppConfig().webhookVerifyToken;
    const tokenBuf = Buffer.from(token);
    const envBuf = Buffer.from(envToken);
    if (mode === "subscribe" && envBuf.length > 0 && tokenBuf.length === envBuf.length && timingSafeEqual(tokenBuf, envBuf)) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send("Webhook verification failed.");
  });

  app.post("/api/whatsapp/webhook", async (req, res, next) => {
    try {
      if (!checkRateLimit(webhookAttempts, `whatsapp:${req.ip || "unknown"}`, 120, 60_000)) {
        return res.status(429).json({ error: "Too many webhook requests." });
      }
      const envCfg = envWhatsAppConfig();
      const requireSignature = Boolean(
        envCfg.appSecret ||
        envCfg.cloudApiEnabled ||
        process.env.NODE_ENV === "production",
      );
      if (requireSignature) {
        if (!envCfg.appSecret) {
          return res.status(503).json({ error: "WhatsApp webhook signature secret is not configured." });
        }
        const sig = String(req.headers["x-hub-signature-256"] || "");
        if (!verifyWebhookSignature(req.rawBody || Buffer.from(JSON.stringify(req.body || {})), sig, envCfg.appSecret)) {
          return res.status(401).json({ error: "Invalid webhook signature." });
        }
      }
      const payload = req.body;
      if (payload?.object !== "whatsapp_business_account" || !Array.isArray(payload.entry)) {
        return res.status(200).json({ ok: true, ignored: true });
      }
      const gym = await database.prepare("SELECT id FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) return res.status(200).json({ ok: true, ignored: true });

      const now = nowIso();
      let optOutDirtyRev = 0;
      for (const entry of payload.entry) {
        for (const change of entry.changes || []) {
          const val = change.value || {};
          // Incoming messages
          for (const msg of val.messages || []) {
            const eventHash = createHash("sha256").update(`in:${msg.id || JSON.stringify(msg)}`).digest("hex");
            const seen = await database.prepare("SELECT event_hash FROM whatsapp_webhook_events WHERE event_hash=?").get(eventHash);
            if (seen) continue;
            await database.prepare("INSERT INTO whatsapp_webhook_events(event_hash,payload_type,processed_at) VALUES(?,?,?)")
              .run(eventHash, "message", now);
            const phone = String(msg.from || "").replace(/\D/g, "");
            const body = String(msg.text?.body || msg.button?.text || `[${msg.type || "media"} message]`).slice(0, 4096);
            const contact = (val.contacts || []).find((c) => c.wa_id === msg.from);
            const stored = await getStoredState(gym.id);
            const matchedMember = stored.state.members.find((m) => normalizeWhatsAppPhone(m.phone, envCfg.countryCode) === phone);
            await database.prepare(`
              INSERT INTO whatsapp_messages(
                id,gym_id,member_id,phone,contact_name,direction,message_type,body,wamid,status,is_read,created_at,updated_at
              ) VALUES(?,?,?,?,?,'inbound',?,?,?,'received',0,?,?)
            `).run(randomUUID(), gym.id, matchedMember?.id || null, phone, contact?.profile?.name || matchedMember?.name || phone, msg.type || "text", body, msg.id || null, now, now);

            // Honor automatic STOP / UNSUBSCRIBE opt-out replies atomically
            if (matchedMember && matchedMember.whatsappOptIn === true && /^(stop|unsubscribe|opt[\s-]?out|cancel)$/i.test(body.trim())) {
              for (let attempt = 0; attempt < 3; attempt += 1) {
                const fresh = await getStoredState(gym.id);
                const nextState = structuredClone(fresh.state);
                const target = nextState.members.find((m) => m.id === matchedMember.id);
                if (!target || target.whatsappOptIn !== true) break;
                target.whatsappOptIn = false;
                target.whatsappOptOutAt = now;
                const rev = fresh.revision + 1;
                const updated = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
                  .run(rev, JSON.stringify(validateState(nextState)), now, gym.id, fresh.revision);
                if (Number(updated?.changes) === 1) {
                  await audit(gym.id, null, `Member ${matchedMember.id} opted out of WhatsApp via STOP reply`);
                  optOutDirtyRev = rev;
                  break;
                }
              }
            }
          }
          if (optOutDirtyRev) {
            broadcastState(gym.id, optOutDirtyRev, "whatsapp-opt-out");
            optOutDirtyRev = 0;
          }
          // Delivery/read/failed statuses
          for (const st of val.statuses || []) {
            const eventHash = createHash("sha256").update(`st:${st.id}:${st.status}:${st.timestamp}`).digest("hex");
            const seen = await database.prepare("SELECT event_hash FROM whatsapp_webhook_events WHERE event_hash=?").get(eventHash);
            if (seen) continue;
            await database.prepare("INSERT INTO whatsapp_webhook_events(event_hash,payload_type,processed_at) VALUES(?,?,?)")
              .run(eventHash, `status_${st.status}`, now);
            const allowedStatus = new Set(["sent", "delivered", "read", "failed"]);
            if (!allowedStatus.has(st.status) || !st.id) continue;
            const errObj = Array.isArray(st.errors) ? st.errors[0] : null;
            await database.prepare(`
              UPDATE whatsapp_messages
              SET status=?,
                  delivered_at=CASE WHEN ?='delivered' THEN ? ELSE delivered_at END,
                  read_at=CASE WHEN ?='read' THEN ? ELSE read_at END,
                  error_code=CASE WHEN ?='failed' THEN ? ELSE error_code END,
                  error_message=CASE WHEN ?='failed' THEN ? ELSE error_message END,
                  updated_at=?
              WHERE wamid=?
            `).run(
              st.status,
              st.status, now,
              st.status, now,
              st.status, errObj ? String(errObj.code || "") : null,
              st.status, errObj ? String(errObj.title || errObj.message || "").slice(0, 240) : null,
              now, st.id,
            );
          }
        }
      }
      res.status(200).json({ ok: true });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Physical Biometric Device Ingest (authenticated by device API key)
  // -------------------------------------------------------
  // ZKTeco ADMS / Push Protocol (/iclock/cdata & /iclock/getrequest)
  // -------------------------------------------------------
  function normalizeClientIp(raw) {
    return String(raw || "").trim().replace(/^::ffff:/i, "");
  }

  function verifyZktecoAccess(req, res) {
    const allowedIps = String(process.env.ZKTECO_ALLOWED_IPS || "")
      .split(",")
      .map((ip) => normalizeClientIp(ip))
      .filter(Boolean);
    const sharedSecret = String(process.env.ZKTECO_SHARED_SECRET || "").trim();
    const allowSerialOnly = process.env.ZKTECO_ALLOW_SERIAL_ONLY === "true";

    if (process.env.NODE_ENV === "production" && allowedIps.length === 0 && !sharedSecret && !allowSerialOnly) {
      res.status(503).type("text/plain").send("ERROR: Device endpoint requires ZKTECO_SHARED_SECRET or ZKTECO_ALLOWED_IPS");
      return false;
    }

    if (allowedIps.length > 0) {
      const clientIp = normalizeClientIp(req.ip);
      if (!allowedIps.includes(clientIp)) {
        res.status(403).type("text/plain").send("ERROR: IP not allowed");
        return false;
      }
    }

    if (sharedSecret) {
      const provided = String(req.headers["x-zkteco-token"] || req.query.token || req.query.secret || "").trim();
      const expectedBuf = Buffer.from(sharedSecret, "utf8");
      const providedBuf = Buffer.from(provided, "utf8");
      const ok = expectedBuf.length > 0 && expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
      if (!ok) {
        res.status(403).type("text/plain").send("ERROR: Unauthorized device");
        return false;
      }
    }
    return true;
  }

  app.get("/iclock/cdata", async (req, res, next) => {
    try {
      if (!verifyZktecoAccess(req, res)) return;
      const sn = String(req.query.SN || req.query.sn || "").trim();
      if (!isValidDeviceSerial(sn)) return res.status(400).type("text/plain").send("ERROR: Invalid SN");
      if (!checkRateLimit(deviceAttempts, `zk_get:${req.ip || "unknown"}:${sn}`, 60, 60_000)) {
        return res.status(429).type("text/plain").send("ERROR: Rate limit");
      }
      const device = await database
        .prepare("SELECT * FROM biometric_devices WHERE serial_number=? AND revoked_at IS NULL")
        .get(sn);
      if (!device) return res.status(403).type("text/plain").send("ERROR: Unregistered device");
      await database
        .prepare("UPDATE biometric_devices SET last_heartbeat=?, status='active' WHERE id=?")
        .run(nowIso(), device.id);
      const reply = [
        `GET OPTION FROM: ${sn}`,
        "ATTLOGStamp=0",
        "OPERLOGStamp=9999",
        "ATTPHOTOStamp=None",
        "ErrorDelay=30",
        "Delay=10",
        "TransTimes=00:00;14:05",
        "TransInterval=1",
        "TransFlag=1111000000",
        "Realtime=1",
        "Encrypt=0",
        "",
      ].join("\n");
      res.status(200).type("text/plain").send(reply);
    } catch (err) { next(err); }
  });

  app.get("/iclock/getrequest", async (req, res, next) => {
    try {
      if (!verifyZktecoAccess(req, res)) return;
      const sn = String(req.query.SN || req.query.sn || "").trim();
      if (!isValidDeviceSerial(sn)) return res.status(400).type("text/plain").send("ERROR");
      if (!checkRateLimit(deviceAttempts, `zk_poll:${req.ip || "unknown"}:${sn}`, 120, 60_000)) {
        return res.status(429).type("text/plain").send("ERROR");
      }
      const device = await database
        .prepare("SELECT id FROM biometric_devices WHERE serial_number=? AND revoked_at IS NULL")
        .get(sn);
      if (!device) return res.status(403).type("text/plain").send("ERROR");
      await database
        .prepare("UPDATE biometric_devices SET last_heartbeat=?, status='active' WHERE id=?")
        .run(nowIso(), device.id);
      res.status(200).type("text/plain").send("OK");
    } catch (err) { next(err); }
  });

  app.post(
    "/iclock/cdata",
    express.text({ type: ["text/plain", "application/octet-stream", "*/*"], limit: "512kb" }),
    async (req, res, next) => {
      try {
        if (!verifyZktecoAccess(req, res)) return;
        const sn = String(req.query.SN || req.query.sn || "").trim();
        const table = String(req.query.table || "ATTLOG").trim().toUpperCase();
        if (!isValidDeviceSerial(sn)) return res.status(400).type("text/plain").send("ERROR: Invalid SN");
        if (!checkRateLimit(deviceAttempts, `zk_post:${req.ip || "unknown"}:${sn}`, 60, 60_000)) {
          return res.status(429).type("text/plain").send("ERROR: Rate limit");
        }
        const device = await database
          .prepare("SELECT * FROM biometric_devices WHERE serial_number=? AND revoked_at IS NULL")
          .get(sn);
        if (!device) return res.status(403).type("text/plain").send("ERROR: Unregistered device");

        const now = nowIso();
        await database
          .prepare("UPDATE biometric_devices SET last_heartbeat=?, status='active' WHERE id=?")
          .run(now, device.id);

        if (table !== "ATTLOG") {
          return res.status(200).type("text/plain").send("OK");
        }

        const rawBody = typeof req.body === "string" ? req.body : String(req.body || "");
        const punches = parseZktecoAttLog(rawBody, sn);
        if (punches.length === 0) {
          return res.status(200).type("text/plain").send("OK: 0");
        }

        const stored = await getStoredState(device.gym_id);
        let acceptedCount = 0;
        let stateDirty = false;

        for (const norm of punches) {
          const dup = await database
            .prepare("SELECT id FROM device_attendance_events WHERE device_id=? AND event_id=?")
            .get(device.id, norm.eventId);
          if (dup) continue;

          const extDigits = norm.externalUserId.replace(/\D/g, "");
          const member = stored.state.members.find((m) =>
            m.id === norm.externalUserId ||
            (m.memberCode && m.memberCode === norm.externalUserId) ||
            (extDigits.length >= 7 && m.phone && m.phone.replace(/\D/g, "") === extDigits),
          );
          let eventStatus = "unmapped";
          let reason = "No active member matched ZKTeco User ID / PIN";

          if (member) {
            const visitDate = dateForGym(new Date(norm.eventTime));
            const alreadyVisited = stored.state.attendance.some(
              (e) => e.memberId === member.id && e.date === visitDate,
            );
            if (alreadyVisited) {
              eventStatus = "duplicate";
              reason = "Member already checked in on this date";
            } else {
              eventStatus = "accepted";
              reason = null;
              acceptedCount += 1;
              stateDirty = true;
              stored.state.attendance.push({
                id: randomUUID(),
                memberId: member.id,
                date: visitDate,
                checkIn: norm.eventTime,
                source: `zkteco:${device.name}`,
              });
              stored.state.activity.unshift({
                id: randomUUID(),
                text: `ZKTeco check-in (${device.name}): ${member.name}`,
                at: now,
              });
            }
          }

          await database
            .prepare(`
              INSERT INTO device_attendance_events(
                id,gym_id,device_id,event_id,external_user_id,member_id,event_time,verification_method,status,reason,raw_hash,created_at
              ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
            `)
            .run(
              randomUUID(),
              device.gym_id,
              device.id,
              norm.eventId,
              norm.externalUserId,
              member?.id || null,
              norm.eventTime,
              norm.verificationMethod,
              eventStatus,
              reason,
              norm.rawHash,
              now,
            );
        }

        if (stateDirty) {
          stored.state.activity = stored.state.activity.slice(0, 500);
          const updatedRev = stored.revision + 1;
          const updated = await database
            .prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
            .run(updatedRev, JSON.stringify(validateState(stored.state)), now, device.gym_id, stored.revision);
          if (Number(updated?.changes) === 1) {
            await audit(device.gym_id, null, `ZKTeco device ${device.name} recorded ${acceptedCount} check-in(s)`);
            broadcastState(device.gym_id, updatedRev, `zkteco:${device.id}`);
          }
        }

        res.status(200).type("text/plain").send(`OK: ${punches.length}`);
      } catch (err) { next(err); }
    },
  );

  // -------------------------------------------------------
  app.post("/api/devices/ingest", async (req, res, next) => {
    try {
      if (!checkRateLimit(deviceAttempts, `ingest:${req.ip || "unknown"}`, 120, 60_000)) {
        return res.status(429).json({ error: "Too many device requests." });
      }
      const apiKey = String(req.headers["x-device-api-key"] || "").trim();
      if (!apiKey) return res.status(401).json({ error: "Missing X-Device-Api-Key header." });
      const keyHash = hashDeviceApiKey(apiKey);
      const device = await database.prepare("SELECT * FROM biometric_devices WHERE api_key_hash=? AND revoked_at IS NULL").get(keyHash);
      if (!device) return res.status(401).json({ error: "Invalid or revoked device API key." });
      const norm = normalizeIncomingAttendanceEvent(device.protocol, req.body);

      const dup = await database.prepare(
        "SELECT id FROM device_attendance_events WHERE device_id=? AND event_id=?",
      ).get(device.id, norm.eventId);
      if (dup) {
        return res.status(200).json({ ok: true, status: "duplicate", message: "Duplicate event ignored safely." });
      }

      const stored = await getStoredState(device.gym_id);
      const extDigits = norm.externalUserId.replace(/\D/g, "");
      const member = stored.state.members.find((m) =>
        m.id === norm.externalUserId ||
        (m.memberCode && m.memberCode === norm.externalUserId) ||
        (extDigits.length >= 7 && m.phone && m.phone.replace(/\D/g, "") === extDigits),
      );
      const now = nowIso();
      let eventStatus = "unmapped";
      let reason = "No active member matched externalUserId";
      let updatedRev = null;

      if (member) {
        const visitDate = dateForGym(new Date(norm.eventTime));
        const alreadyVisited = stored.state.attendance.some((e) => e.memberId === member.id && e.date === visitDate);
        if (alreadyVisited) {
          eventStatus = "duplicate";
          reason = "Member already checked in on this date";
        } else {
          eventStatus = "accepted";
          reason = null;
          stored.state.attendance.push({
            id: randomUUID(),
            memberId: member.id,
            date: visitDate,
            checkIn: norm.eventTime,
            source: `device:${device.name}`,
          });
          stored.state.activity.unshift({
            id: randomUUID(),
            text: `Device check-in (${device.name}): ${member.name}`,
            at: now,
          });
          stored.state.activity = stored.state.activity.slice(0, 500);
          const candidateRev = stored.revision + 1;
          const updated = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
            .run(candidateRev, JSON.stringify(validateState(stored.state)), now, device.gym_id, stored.revision);
          if (Number(updated?.changes) === 1) {
            updatedRev = candidateRev;
          } else {
            return res.status(409).json({ error: "Gym state changed concurrently. Please retry check-in ingest." });
          }
        }
      }

      await database.prepare(`
        INSERT INTO device_attendance_events(
          id,gym_id,device_id,event_id,external_user_id,member_id,event_time,verification_method,status,reason,raw_hash,created_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(randomUUID(), device.gym_id, device.id, norm.eventId, norm.externalUserId, member?.id || null, norm.eventTime, norm.verificationMethod, eventStatus, reason, norm.rawHash, now);

      await database.prepare("UPDATE biometric_devices SET last_heartbeat=?, status='active' WHERE id=?").run(now, device.id);
      if (updatedRev) {
        await audit(device.gym_id, null, `Biometric device ${device.name} recorded check-in for ${member.id}`);
        broadcastState(device.gym_id, updatedRev, `device:${device.id}`);
      }
      res.status(eventStatus === "accepted" ? 201 : 200).json({ ok: true, status: eventStatus, memberId: member?.id || null, reason });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Authenticated Routes Below
  // -------------------------------------------------------
  app.get("/api/session", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const stored = await getStoredState(session.gym_id);
      res.json({
        user: publicUser(session),
        csrf: session.csrf_token,
        revision: stored.revision,
      });
    } catch (err) { next(err); }
  });

  app.post("/api/logout", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      await database.prepare("DELETE FROM sessions WHERE token_hash=?").run(session.token_hash);
      await audit(session.gym_id, session.user_id, "Signed out");
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.post("/api/sessions/revoke-all", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      await database.prepare("DELETE FROM sessions WHERE user_id=?").run(session.user_id);
      await audit(session.gym_id, session.user_id, "Revoked all active sessions");
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.post("/api/account/password", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!checkRateLimit(authAttempts, `pwchange:${session.user_id}`, 8, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many password change attempts. Wait and try again." });
      }
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = req.body?.newPassword;
      const user = await database.prepare("SELECT id,password_salt,password_hash FROM users WHERE id=?").get(session.user_id);
      if (!user || !(await verifyPassword(currentPassword, user.password_salt, user.password_hash))) {
        return res.status(401).json({ error: "Current password is incorrect." });
      }
      const hashed = await hashPassword(newPassword);
      await database.transaction(async () => {
        await database.prepare("UPDATE users SET password_salt=?,password_hash=? WHERE id=?")
          .run(hashed.salt, hashed.hash, session.user_id);
        await database.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash<>?")
          .run(session.user_id, session.token_hash);
        await audit(session.gym_id, session.user_id, "Changed account password and revoked other sessions");
      });
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  // WebAuthn registration & management (authenticated)
  app.post("/api/auth/webauthn/register/options", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const options = await webAuthn.createRegistrationOptions({
        user: { id: session.user_id, email: session.email, name: session.name, gym_id: session.gym_id },
        gymName: session.gym_name,
        originUrl: requestOrigin(req),
      });
      res.json(options);
    } catch (err) { next(err); }
  });

  app.post("/api/auth/webauthn/register/verify", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const cred = await webAuthn.verifyRegistration({
        user: { id: session.user_id, gym_id: session.gym_id },
        responseBody: req.body?.credential || req.body?.response,
        deviceName: req.body?.deviceName,
        originUrl: requestOrigin(req),
      });
      await audit(session.gym_id, session.user_id, `Registered passkey device: ${cred.deviceName}`);
      res.status(201).json(cred);
    } catch (err) { next(err); }
  });

  app.get("/api/auth/webauthn/credentials", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const credentials = await webAuthn.listCredentials(session.user_id);
      res.json({ credentials });
    } catch (err) { next(err); }
  });

  app.delete("/api/auth/webauthn/credentials/:id", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const revoked = await webAuthn.revokeCredential(session.user_id, req.params.id);
      if (!revoked) return res.status(404).json({ error: "Passkey not found or already revoked." });
      await audit(session.gym_id, session.user_id, "Revoked a passkey device");
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  // State Sync
  app.get("/api/state", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const stored = await getStoredState(session.gym_id);
      res.json({ state: scopedState(stored.state, session), revision: stored.revision });
    } catch (err) { next(err); }
  });

  app.put("/api/state", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (session.role === "member") return res.status(403).json({ error: "Member portal accounts cannot edit gym records." });
      const data = req.body || {};
      const expectedRevision = Number(data.revision);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        return res.status(400).json({ error: "Invalid sync revision." });
      }
      const incoming = validateState(data.state);
      const current = await getStoredState(session.gym_id);
      if (current.revision !== expectedRevision) {
        return res.status(409).json({ error: "Gym data changed on another device. Reload before editing again.", revision: current.revision });
      }
      const merged = structuredClone(current.state);
      const allowed = effectiveSectionsForSession(session);
      const allowedMods = effectiveRecordModulesForSession(session);
      let changed = false;
      for (const section of allowed) {
        if (section === "records") {
          const modules = allowedMods === null ? Object.keys(incoming.records || {}) : allowedMods;
          for (const mod of modules) {
            if (!Array.isArray(incoming.records?.[mod])) continue;
            if (JSON.stringify(current.state.records?.[mod] || []) !== JSON.stringify(incoming.records[mod])) {
              merged.records[mod] = incoming.records[mod];
              changed = true;
            }
          }
        } else if (Object.hasOwn(data.state, section) && JSON.stringify(current.state[section]) !== JSON.stringify(incoming[section])) {
          merged[section] = incoming[section];
          changed = true;
        }
      }
      if (session.role === "admin") {
        for (const section of ["members", "archivedMembers", "attendance", "payments", "records", "activity", "settings"]) {
          if (Object.hasOwn(data.state, section)) merged[section] = incoming[section];
        }
        changed = true;
      } else {
        // Non-admin staff guardrails: prevent bulk wipes, erasing opted-out flags, or altering paid receipts
        if (allowed.includes("members") && Object.hasOwn(data.state, "members")) {
          const nextMemberIds = new Set([
            ...merged.members.map((m) => m.id),
            ...(merged.archivedMembers || []).map((m) => m.id),
          ]);
          const nextMemberById = new Map(merged.members.map((m) => [m.id, m]));
          for (const oldM of current.state.members) {
            if (!nextMemberIds.has(oldM.id)) {
              return res.status(403).json({
                error: "Only the owner/admin can permanently delete member records. Archive instead.",
              });
            }
            const nextM = nextMemberById.get(oldM.id);
            if (nextM && oldM.whatsappOptIn === false && oldM.whatsappOptOutAt && nextM.whatsappOptIn === true) {
              return res.status(403).json({
                error: "Only the owner/admin can re-enable WhatsApp messages for a member who opted out.",
              });
            }
          }
        }
        if (allowed.includes("payments") && Object.hasOwn(data.state, "payments")) {
          const nextPaymentsById = new Map((merged.payments || []).map((p) => [p.id, p]));
          for (const oldP of current.state.payments || []) {
            if (String(oldP.status || "").toLowerCase() !== "paid") continue;
            const nextP = nextPaymentsById.get(oldP.id);
            if (
              !nextP ||
              String(nextP.status || "").toLowerCase() !== "paid" ||
              nextP.memberId !== oldP.memberId ||
              Number(nextP.amount) !== Number(oldP.amount) ||
              String(nextP.date || "") !== String(oldP.date || "")
            ) {
              return res.status(403).json({
                error: "Only the owner/admin can edit or remove historical paid receipts.",
              });
            }
          }
        }
        if (allowed.includes("records")) {
          const protectedRecordMods = new Set(["privacyRequests", "reviews", "joinRequests", "freezeRequests", "paymentProofs"]);
          const modules = allowedMods === null ? Object.keys(incoming.records || {}) : allowedMods;
          for (const mod of modules) {
            if (!Array.isArray(incoming.records?.[mod])) continue;
            const oldArr = Array.isArray(current.state.records?.[mod]) ? current.state.records[mod] : [];
            const nextArr = Array.isArray(merged.records?.[mod]) ? merged.records[mod] : [];
            if (protectedRecordMods.has(mod)) {
              const nextIds = new Set(nextArr.map((item) => item?.id).filter((id) => typeof id === "string"));
              for (const oldItem of oldArr) {
                if (typeof oldItem?.id === "string" && !nextIds.has(oldItem.id)) {
                  return res.status(403).json({
                    error: `Only the owner/admin can delete entries from ${mod}.`,
                  });
                }
              }
            } else if (oldArr.length >= 3 && oldArr.length - nextArr.length > 1) {
              return res.status(403).json({
                error: `Only the owner/admin can bulk-delete entries from ${mod}.`,
              });
            }
          }
        }
      }
      if (!changed) return res.json({ revision: current.revision, state: scopedState(current.state, session) });
      const gymName = session.role === "admin" && merged.settings?.gymName?.trim()
        ? merged.settings.gymName.trim().slice(0, 80)
        : current.state.settings?.gymName || session.gym_name;
      merged.settings = { ...(merged.settings || {}), gymName };
      const safeMerged = validateState(merged);
      const nextRevision = current.revision + 1;
      await database.transaction(async () => {
        const update = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(nextRevision, JSON.stringify(safeMerged), nowIso(), session.gym_id, expectedRevision);
        if (Number(update.changes) !== 1) {
          throw Object.assign(new Error("Gym data changed on another device."), { status: 409, revision: (await getStoredState(session.gym_id)).revision });
        }
        if (session.role === "admin" && gymName !== session.gym_name) {
          await database.prepare("UPDATE gyms SET name=? WHERE id=?").run(gymName, session.gym_id);
        }
        await audit(session.gym_id, session.user_id, "Updated gym records");
      });
      broadcastState(session.gym_id, nextRevision, session.user_id);
      res.json({ revision: nextRevision, state: scopedState(safeMerged, { ...session, gym_name: gymName }) });
    } catch (err) { next(err); }
  });

  // SSE Live updates
  app.get("/api/events", async (req, res) => {
    const session = await sessionFor(req);
    if (!session) return res.status(401).json({ error: "Sign in required." });
    let userCount = 0;
    let gymCount = 0;
    for (const c of sseClients) {
      if (c.gymId === session.gym_id) gymCount += 1;
      if (c.userId === session.user_id) userCount += 1;
    }
    if (userCount >= 10 || gymCount >= 100) {
      return res.status(429).json({ error: "Too many live event connections open." });
    }
    res.writeHead(200, {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
    });
    const client = { gymId: session.gym_id, userId: session.user_id, res };
    sseClients.add(client);
    try {
      const rev = (await getStoredState(session.gym_id)).revision;
      res.write(`event: ready\ndata: ${JSON.stringify({ revision: rev })}\n\n`);
    } catch { /* ignore */ }
    const heartbeat = setInterval(() => {
      try { res.write(": keepalive\n\n"); } catch { clearInterval(heartbeat); sseClients.delete(client); }
    }, 25000);
    req.on("close", () => { clearInterval(heartbeat); sseClients.delete(client); });
  });

  // Users & Invitations
  app.get("/api/users", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can manage accounts." });
      const rawUsers = await database.prepare(
        "SELECT id,email,name,role,member_id,active,allowed_tabs,created_at,last_login,google_sub IS NOT NULL AS google_linked FROM users WHERE gym_id=? ORDER BY created_at",
      ).all(session.gym_id);
      const rawInvites = await database.prepare(
        "SELECT email,role,member_id,allowed_tabs,expires_at,created_at FROM invites WHERE gym_id=? AND accepted_at IS NULL AND expires_at>? ORDER BY created_at DESC",
      ).all(session.gym_id, Date.now());
      res.json({
        users: rawUsers.map((u) => ({ ...u, allowedTabs: parseAllowedTabs(u.allowed_tabs) })),
        invites: rawInvites.map((inv) => ({ ...inv, allowedTabs: parseAllowedTabs(inv.allowed_tabs) })),
      });
    } catch (err) { next(err); }
  });

  app.get("/api/email/status", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      res.json({ configured: isEmailConfigured() });
    } catch (err) { next(err); }
  });

  // Admin SMTP test email (sends only to the authenticated admin's own email address)
  app.post("/api/email/test", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can send a test email." });
      if (!checkRateLimit(actionAttempts, `email_test:${session.user_id}`, 5, 10 * 60_000)) {
        return res.status(429).json({ error: "Too many test emails sent recently. Please wait a few minutes." });
      }
      if (!isEmailConfigured()) {
        return res.json({
          sent: false,
          configured: false,
          error: "SMTP is not configured on this server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in server environment variables.",
        });
      }
      const result = await sendDpdpNoticeEmail({
        to: session.email,
        gymName: session.gym_name || "Black Demon Fitness",
        subject: `${session.gym_name || "Black Demon Fitness"} — SMTP Email Test`,
        heading: "SMTP Email Delivery Verified",
        bodyLines: [
          `This test email confirms your server SMTP configuration is working for ${session.gym_name || "Black Demon Fitness"}.`,
          "Automated invite links, minor guardian OTP verification codes, 48-hour pre-erasure warnings, and 72-hour breach notices can now be emailed directly.",
        ],
      });
      await audit(session.gym_id, session.user_id, `Sent SMTP test email (${result.sent ? "success" : "failed"})`);
      res.status(result.sent ? 200 : 502).json({ ...result, configured: true, to: session.email });
    } catch (err) { next(err); }
  });

  app.post("/api/invites", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can invite users." });
      if (!requireCsrf(req, res, session)) return;
      if (!checkRateLimit(actionAttempts, `invite_create:${session.user_id}`, 25, 10 * 60_000)) {
        return res.status(429).json({ error: "Too many invitations created recently. Please wait a few minutes." });
      }
      const email = String(req.body?.email || "").trim().toLowerCase();
      const role = String(req.body?.role || "");
      const memberId = typeof req.body?.memberId === "string" && req.body.memberId ? req.body.memberId : null;
      const recipientName = typeof req.body?.recipientName === "string" ? req.body.recipientName.trim().slice(0, 80) : "";
      const shouldSendEmail = req.body?.sendEmail === true;
      if (!safeEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
      if (!INVITABLE_ROLES.has(role)) {
        return res.status(400).json({ error: "Choose a supported role." });
      }
      if (await database.prepare("SELECT id FROM users WHERE gym_id=? AND email=?").get(session.gym_id, email)) {
        return res.status(409).json({ error: "An account already uses this email." });
      }
      if (role === "member") {
        const stored = await getStoredState(session.gym_id);
        if (!memberId || !stored.state.members.some((m) => m.id === memberId)) {
          return res.status(400).json({ error: "Choose a current gym member for the member portal account." });
        }
      }
      const allowedTabs = role === "member" ? null : normalizeAllowedTabsInput(req.body?.allowedTabs, role);
      const allowedTabsJson = allowedTabs ? JSON.stringify(allowedTabs) : null;
      const rawToken = randomBytes(32).toString("base64url");
      const expires = Date.now() + inviteLifetimeMs;
      const expiresAt = new Date(expires).toISOString();
      const inviteUrl = `${requestOrigin(req)}/login?invite=${encodeURIComponent(rawToken)}`;
      await database.prepare(
        "INSERT INTO invites(token_hash,gym_id,created_by,email,role,member_id,allowed_tabs,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
      ).run(tokenHash(rawToken), session.gym_id, session.user_id, email, role, role === "member" ? memberId : null, allowedTabsJson, expires, nowIso());

      let emailResult = { sent: false, status: "skipped", error: null };
      if (shouldSendEmail) {
        emailResult = await sendInviteEmail({
          to: email,
          role,
          gymName: session.gym_name,
          inviteUrl,
          expiresAt,
          recipientName,
        });
      }

      await audit(
        session.gym_id,
        session.user_id,
        `Invited ${role}: ${email}${allowedTabs ? " (custom access)" : ""}${emailResult.sent ? " · emailed" : ""}`,
      );
      res.status(201).json({
        email,
        role,
        memberId: role === "member" ? memberId : null,
        allowedTabs,
        token: rawToken,
        expiresAt,
        inviteUrl,
        emailSent: Boolean(emailResult.sent),
        emailStatus: emailResult.status,
        emailError: emailResult.error || null,
      });
    } catch (err) { next(err); }
  });

  app.patch("/api/users/:id", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can manage accounts." });
      if (!requireCsrf(req, res, session)) return;
      const userId = req.params.id;
      const target = await database.prepare("SELECT id,role,active,member_id,allowed_tabs,email FROM users WHERE id=? AND gym_id=?").get(userId, session.gym_id);
      if (!target) return res.status(404).json({ error: "User account not found." });

      const hasActive = Object.hasOwn(req.body || {}, "active");
      const hasRole = Object.hasOwn(req.body || {}, "role");
      const hasAllowedTabs = Object.hasOwn(req.body || {}, "allowedTabs");
      if (!hasActive && !hasRole && !hasAllowedTabs) {
        return res.status(400).json({ error: "Specify active status, role, or tab access to update." });
      }
      if (hasActive && typeof req.body.active !== "boolean") {
        return res.status(400).json({ error: "Specify active as a boolean." });
      }
      if (target.id === session.user_id && hasActive && req.body.active === false) {
        return res.status(400).json({ error: "You cannot deactivate your own account." });
      }
      if (target.id === session.user_id && (hasRole || hasAllowedTabs)) {
        return res.status(400).json({ error: "You cannot change your own role or tab access." });
      }
      if (target.role === "admin" && (hasRole || hasAllowedTabs || (hasActive && req.body.active === false))) {
        return res.status(400).json({ error: "Owner accounts cannot be demoted, restricted, or deactivated here." });
      }

      let nextRole = target.role;
      if (hasRole) {
        const requestedRole = String(req.body.role || "");
        if (!INVITABLE_ROLES.has(requestedRole)) {
          return res.status(400).json({ error: "Choose a supported non-owner role." });
        }
        if (requestedRole === "member" && !target.member_id) {
          return res.status(400).json({ error: "Cannot change a staff account to Member Portal without a linked member profile." });
        }
        nextRole = requestedRole;
      }

      let nextAllowedTabs = parseAllowedTabs(target.allowed_tabs);
      if (nextRole === "member") {
        nextAllowedTabs = null;
      } else if (hasAllowedTabs) {
        nextAllowedTabs = normalizeAllowedTabsInput(req.body.allowedTabs, nextRole);
      } else if (hasRole && nextRole !== target.role && STAFF_ROLES.has(nextRole)) {
        // When changing role preset without explicit custom tabs, reset to new role's default preset
        nextAllowedTabs = null;
      }

      const nextActive = hasActive ? (req.body.active ? 1 : 0) : target.active;
      const nextAllowedTabsJson = nextAllowedTabs ? JSON.stringify(nextAllowedTabs) : null;
      const actions = [];
      if (hasActive && nextActive !== target.active) actions.push(req.body.active ? "Activated" : "Deactivated");
      if (hasRole && nextRole !== target.role) actions.push(`Changed role to ${nextRole}`);
      if (hasAllowedTabs) actions.push(nextAllowedTabs ? "Updated custom tab access" : "Reset tab access to role default");

      await database.transaction(async () => {
        await database.prepare(
          "UPDATE users SET active=?,role=?,allowed_tabs=? WHERE id=? AND gym_id=?",
        ).run(nextActive, nextRole, nextAllowedTabsJson, userId, session.gym_id);
        if ((hasActive && !req.body.active) || (hasRole && nextRole !== target.role) || hasAllowedTabs) {
          await database.prepare("DELETE FROM sessions WHERE user_id=?").run(userId);
        }
        await audit(session.gym_id, session.user_id, `${actions.join(" · ") || "Updated"} user ${target.email}`);
      });

      const updated = await database.prepare(
        "SELECT id,email,name,role,member_id,active,allowed_tabs,created_at,last_login,google_sub IS NOT NULL AS google_linked FROM users WHERE id=? AND gym_id=?",
      ).get(userId, session.gym_id);
      res.json({ ok: true, user: { ...updated, allowedTabs: parseAllowedTabs(updated.allowed_tabs) } });
    } catch (err) { next(err); }
  });

  // Audit Log
  app.get("/api/audit", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin" && !hasTabAccess(session, "audit")) return res.status(403).json({ error: "Audit trail restricted to admins and managers." });
      const events = await database.prepare(`
        SELECT a.id,a.action,a.created_at,u.name AS user_name,u.email AS user_email
        FROM audit_events a LEFT JOIN users u ON u.id=a.user_id
        WHERE a.gym_id=? ORDER BY a.created_at DESC LIMIT 500
      `).all(session.gym_id);
      res.json({ events });
    } catch (err) { next(err); }
  });

  // QR Check-In
  app.get("/api/attendance-qr.svg", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!hasTabAccess(session, "qr-checkin")) {
        return res.status(403).json({ error: "Not permitted to view check-in QR code." });
      }
      const qrUrl = `${requestOrigin(req)}/app?checkin=1`;
      const svg = await QRCode.toString(qrUrl, {
        type: "svg",
        errorCorrectionLevel: "H",
        margin: 3,
        width: 512,
        color: { dark: "#090909", light: "#FFFFFF" },
      });
      res.setHeader("Cache-Control", "no-store");
      res.type("image/svg+xml").send(svg);
    } catch (err) { next(err); }
  });

  app.post("/api/member-check-in", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Sign in with a linked member account to check yourself in." });
      }
      let result;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === session.member_id);
        if (!member) throw Object.assign(new Error("Member record is no longer active."), { status: 403 });
        const stamp = nowIso();
        const date = dateForGym(new Date(stamp));
        if (member.frozen) {
          throw Object.assign(new Error("Your membership is currently frozen. Please contact the front desk."), { status: 403 });
        }
        if (member.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(member.endDate)) && String(member.endDate) < date) {
          throw Object.assign(new Error("Your membership has expired. Renew your plan to check in."), { status: 403 });
        }
        const existing = stored.state.attendance.find((e) => e.memberId === member.id && e.date === date);
        if (existing) {
          result = { alreadyCheckedIn: true, checkIn: existing.checkIn, revision: stored.revision };
          return;
        }
        stored.state.attendance.push({ id: randomUUID(), memberId: member.id, date, checkIn: stamp, source: "qr-self" });
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(stored.state), stamp, session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Member checked in via QR: ${member.id}`);
        result = { alreadyCheckedIn: false, checkIn: stamp, revision: rev };
      });
      if (!result.alreadyCheckedIn) broadcastState(session.gym_id, result.revision, session.user_id);
      res.status(result.alreadyCheckedIn ? 200 : 201).json({ ok: true, ...result });
    } catch (err) { next(err); }
  });

  app.post("/api/check-in/verify", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!["admin", "manager", "trainer", "frontdesk"].includes(session.role)) {
        return res.status(403).json({ error: "Your role cannot record check-ins." });
      }
      const memberId = String(req.body?.memberId || "");
      const stored = await getStoredState(session.gym_id);
      const member = stored.state.members.find((m) => m.id === memberId);
      if (!member) return res.status(404).json({ error: "Member not found." });
      const stamp = nowIso();
      const date = dateForGym(new Date(stamp));
      if (stored.state.attendance.some((e) => e.memberId === member.id && e.date === date)) {
        return res.status(409).json({ error: "This member already checked in today." });
      }
      stored.state.attendance.push({ id: randomUUID(), memberId: member.id, date, checkIn: stamp, source: "desk" });
      const rev = stored.revision + 1;
      await database.transaction(async () => {
        const update = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(stored.state), stamp, session.gym_id, stored.revision);
        if (Number(update.changes) !== 1) throw Object.assign(new Error("State conflict. Reload and try again."), { status: 409 });
        await audit(session.gym_id, session.user_id, `Checked in member: ${member.name}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, revision: rev, date, checkIn: stamp });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Live Floor Crowd Meter (authenticated gym-scoped)
  // -------------------------------------------------------
  app.get("/api/crowd-status", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const stored = await getStoredState(session.gym_id);
      res.json(computeCrowdStatus(stored.state));
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Progress & Personal Records (PR) Log
  // -------------------------------------------------------
  app.post("/api/progress-logs", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!checkRateLimit(actionAttempts, `progress:${session.user_id}`, 40, 60_000)) {
        return res.status(429).json({ error: "Too many log requests. Please wait a moment." });
      }
      const body = req.body || {};
      const isStaff = ["admin", "manager", "trainer"].includes(session.role);
      const targetMemberId = session.role === "member" ? session.member_id : String(body.memberId || "");
      if (!targetMemberId || (!isStaff && session.role !== "member")) {
        return res.status(403).json({ error: "Not authorized to log progress for this member." });
      }

      const type = ["weight", "measurement", "lift"].includes(body.type) ? body.type : "lift";
      const metricName = String(body.metricName || (type === "weight" ? "Body Weight" : "")).trim().slice(0, 60);
      const value = Number(body.value);
      const unit = String(body.unit || "kg").trim().slice(0, 12);
      const repsRaw = body.reps === undefined || body.reps === null || body.reps === "" ? null : Math.round(Number(body.reps));
      const reps = repsRaw !== null && Number.isFinite(repsRaw) && repsRaw >= 1 && repsRaw <= 500 ? repsRaw : null;
      const note = String(body.note || "").trim().slice(0, 200);
      const logDate = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : dateForGym();

      if (!metricName) return res.status(400).json({ error: "Enter a metric or exercise name." });
      if (!Number.isFinite(value) || value <= 0 || value > 2000) {
        return res.status(400).json({ error: "Enter a valid positive number." });
      }

      let entry;
      let isNewPR = false;
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member record not found."), { status: 404 });

        const list = Array.isArray(stored.state.records?.progressLogs) ? [...stored.state.records.progressLogs] : [];
        if (type === "lift") {
          const prevMax = list
            .filter((p) => p.memberId === targetMemberId && p.type === "lift" && String(p.metricName).toLowerCase() === metricName.toLowerCase())
            .reduce((mx, p) => Math.max(mx, Number(p.value || 0)), 0);
          isNewPR = value > prevMax;
        }
        entry = {
          id: `prg_${randomUUID().slice(0, 12)}`,
          memberId: targetMemberId,
          date: logDate,
          type,
          metricName,
          value: Math.round(value * 100) / 100,
          unit,
          reps,
          note,
          loggedBy: session.name || session.email || session.role,
          createdAt: nowIso(),
        };
        stored.state.records = { ...(stored.state.records || {}), progressLogs: [entry, ...list].slice(0, 20000) };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "progress",
            summary: `${isNewPR ? "New PR! " : ""}Logged ${metricName}: ${entry.value} ${unit} for ${member.name}`,
            actor: session.name || session.email,
            role: session.role,
            at: nowIso(),
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Logged progress (${metricName}) for ${member.id}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, entry, isNewPR, revision: rev });
    } catch (err) { next(err); }
  });

  app.delete("/api/progress-logs/:id", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const logId = String(req.params.id || "");
      const isStaff = ["admin", "manager", "trainer"].includes(session.role);
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const list = Array.isArray(stored.state.records?.progressLogs) ? stored.state.records.progressLogs : [];
        const target = list.find((p) => p.id === logId);
        if (!target) throw Object.assign(new Error("Progress entry not found."), { status: 404 });
        if (!isStaff && !(session.role === "member" && target.memberId === session.member_id)) {
          throw Object.assign(new Error("Not authorized to delete this entry."), { status: 403 });
        }
        stored.state.records = {
          ...(stored.state.records || {}),
          progressLogs: list.filter((p) => p.id !== logId),
        };
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Deleted progress log ${logId}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, revision: rev });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Single-Use Guest Pass & Referral QR
  // -------------------------------------------------------
  function guestPassCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = randomBytes(6);
    let out = "";
    for (let i = 0; i < 6; i++) out += alphabet[bytes[i] % alphabet.length];
    return `GP-${out}`;
  }

  app.post("/api/guest-passes", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!checkRateLimit(actionAttempts, `guestpass:${session.user_id}`, 10, 60_000)) {
        return res.status(429).json({ error: "Please wait a moment before generating another pass." });
      }
      const isStaff = ["admin", "manager", "frontdesk"].includes(session.role);
      const targetMemberId = session.role === "member" ? session.member_id : String(req.body?.memberId || "");
      if (!targetMemberId || (!isStaff && session.role !== "member")) {
        return res.status(403).json({ error: "Not authorized to issue a guest pass." });
      }
      const guestName = String(req.body?.guestName || "").trim().slice(0, 80);
      const guestPhone = normalizeMobile(String(req.body?.guestPhone || "")).slice(0, 20);

      let pass;
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member record not found."), { status: 404 });
        if (member.frozen) throw Object.assign(new Error("Frozen memberships cannot issue guest passes."), { status: 400 });

        const list = Array.isArray(stored.state.records?.guestPasses) ? [...stored.state.records.guestPasses] : [];
        const today = dateForGym();
        // Auto-mark expired passes before counting active ones
        const normalized = list.map((gp) =>
          gp.status === "Active" && gp.expiresAt && gp.expiresAt.slice(0, 10) < today
            ? { ...gp, status: "Expired" }
            : gp,
        );
        const activeMine = normalized.filter((gp) => gp.referrerMemberId === targetMemberId && gp.status === "Active");
        if (activeMine.length >= 2) {
          throw Object.assign(new Error("You already have 2 active guest passes. Wait for one to be redeemed or revoke it first."), { status: 400 });
        }

        const expiryDays = boundedInt(stored.state.settings?.guestPassExpiryDays, 7, 1, 30);
        const expiresAt = addIsoDays(today, expiryDays);
        pass = {
          id: `gp_${randomUUID().slice(0, 12)}`,
          token: randomBytes(16).toString("hex"),
          code: guestPassCode(),
          referrerMemberId: member.id,
          referrerName: member.name,
          guestName,
          guestPhone,
          status: "Active",
          createdAt: nowIso(),
          expiresAt,
          redeemedAt: null,
          redeemedBy: null,
        };
        stored.state.records = { ...(stored.state.records || {}), guestPasses: [pass, ...normalized].slice(0, 10000) };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "guest-pass",
            summary: `Guest pass ${pass.code} created by ${member.name}`,
            actor: session.name || session.email,
            role: session.role,
            at: nowIso(),
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Created guest pass ${pass.code} for ${member.id}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, pass, revision: rev });
    } catch (err) { next(err); }
  });

  app.get("/api/guest-passes/:id/qr.svg", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const stored = await getStoredState(session.gym_id);
      const list = Array.isArray(stored.state.records?.guestPasses) ? stored.state.records.guestPasses : [];
      const pass = list.find((gp) => gp.id === req.params.id);
      if (!pass) return res.status(404).json({ error: "Guest pass not found." });
      const isStaff = ["admin", "manager", "frontdesk"].includes(session.role);
      if (!isStaff && !(session.role === "member" && pass.referrerMemberId === session.member_id)) {
        return res.status(403).json({ error: "Not authorized to view this guest pass." });
      }
      const qrUrl = `${requestOrigin(req)}/join?pass=${encodeURIComponent(pass.code)}`;
      const svg = await QRCode.toString(qrUrl, {
        type: "svg",
        errorCorrectionLevel: "H",
        margin: 2,
        width: 360,
        color: { dark: "#090909", light: "#FFFFFF" },
      });
      res.setHeader("Cache-Control", "private, max-age=120");
      res.type("image/svg+xml").send(svg);
    } catch (err) { next(err); }
  });

  app.post("/api/guest-passes/:id/revoke", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const isStaff = ["admin", "manager", "frontdesk"].includes(session.role);
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const list = Array.isArray(stored.state.records?.guestPasses) ? [...stored.state.records.guestPasses] : [];
        const idx = list.findIndex((gp) => gp.id === req.params.id);
        if (idx === -1) throw Object.assign(new Error("Guest pass not found."), { status: 404 });
        const pass = list[idx];
        if (!isStaff && !(session.role === "member" && pass.referrerMemberId === session.member_id)) {
          throw Object.assign(new Error("Not authorized to revoke this pass."), { status: 403 });
        }
        if (pass.status !== "Active") {
          throw Object.assign(new Error(`Only active passes can be revoked (current: ${pass.status}).`), { status: 400 });
        }
        list[idx] = { ...pass, status: "Revoked" };
        stored.state.records = { ...(stored.state.records || {}), guestPasses: list };
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Revoked guest pass ${pass.code}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, revision: rev });
    } catch (err) { next(err); }
  });

  app.post("/api/guest-passes/redeem", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) {
        return res.status(403).json({ error: "Only front-desk or management staff can redeem guest passes." });
      }
      if (!checkRateLimit(actionAttempts, `redeem:${session.user_id}`, 30, 60_000)) {
        return res.status(429).json({ error: "Too many redemption attempts. Please wait a moment." });
      }
      const rawCode = String(req.body?.code || "").trim();
      const guestNameInput = String(req.body?.guestName || "").trim().slice(0, 80);
      const guestPhoneInput = normalizeMobile(String(req.body?.guestPhone || "")).slice(0, 20);
      if (!rawCode) return res.status(400).json({ error: "Enter or scan a guest pass code." });

      let redeemed;
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const list = Array.isArray(stored.state.records?.guestPasses) ? [...stored.state.records.guestPasses] : [];
        const needle = rawCode.toUpperCase();
        const idx = list.findIndex((gp) => String(gp.code || "").toUpperCase() === needle || String(gp.token || "").toUpperCase() === needle);
        if (idx === -1) throw Object.assign(new Error("Guest pass code not found."), { status: 404 });

        const pass = list[idx];
        const today = dateForGym();
        if (pass.status === "Redeemed") {
          throw Object.assign(new Error("This guest pass has already been redeemed."), { status: 409 });
        }
        if (pass.status === "Revoked") {
          throw Object.assign(new Error("This guest pass was revoked and cannot be used."), { status: 400 });
        }
        if (pass.expiresAt && pass.expiresAt.slice(0, 10) < today) {
          list[idx] = { ...pass, status: "Expired" };
          stored.state.records = { ...(stored.state.records || {}), guestPasses: list };
          await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
            .run(stored.revision + 1, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
          throw Object.assign(new Error("This guest pass has expired."), { status: 400 });
        }

        const finalName = guestNameInput || pass.guestName || "Guest Visitor";
        const finalPhone = guestPhoneInput || pass.guestPhone || "";
        const stamp = nowIso();
        redeemed = {
          ...pass,
          guestName: finalName,
          guestPhone: finalPhone,
          status: "Redeemed",
          redeemedAt: stamp,
          redeemedBy: session.name || session.email || session.role,
        };
        list[idx] = redeemed;

        const enquiries = Array.isArray(stored.state.records?.enquiries) ? stored.state.records.enquiries : [];
        const referrals = Array.isArray(stored.state.records?.referrals) ? stored.state.records.referrals : [];
        stored.state.records = {
          ...(stored.state.records || {}),
          guestPasses: list,
          enquiries: [
            {
              id: `enq_${randomUUID().slice(0, 10)}`,
              name: finalName,
              phone: finalPhone,
              source: `Guest Pass (${pass.code})`,
              status: "Trial",
              notes: `Referred by ${pass.referrerName}`,
              date: today,
              createdAt: stamp,
            },
            ...enquiries,
          ].slice(0, 10000),
          referrals: [
            {
              id: `ref_${randomUUID().slice(0, 10)}`,
              referrerId: pass.referrerMemberId,
              referrerName: pass.referrerName,
              referredName: finalName,
              referredPhone: finalPhone,
              passCode: pass.code,
              status: "Trial Redeemed",
              date: today,
              createdAt: stamp,
            },
            ...referrals,
          ].slice(0, 10000),
        };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "guest-pass",
            summary: `Redeemed guest pass ${pass.code} for ${finalName} (ref: ${pass.referrerName})`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Redeemed guest pass ${pass.code}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, pass: redeemed, revision: rev });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Membership Freeze Requests & Approval
  // -------------------------------------------------------
  app.post("/api/freeze-requests", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const isStaff = ["admin", "manager", "frontdesk"].includes(session.role);
      const targetMemberId = session.role === "member" ? session.member_id : String(req.body?.memberId || "");
      if (!targetMemberId || (!isStaff && session.role !== "member")) {
        return res.status(403).json({ error: "Not authorized to request a freeze for this member." });
      }
      const startDate = String(req.body?.startDate || "");
      const endDate = String(req.body?.endDate || "");
      const reason = String(req.body?.reason || "").trim().slice(0, 240);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return res.status(400).json({ error: "Select valid start and end dates." });
      }
      const today = dateForGym();
      if (startDate < today) {
        return res.status(400).json({ error: "Freeze start date cannot be in the past." });
      }
      const days = diffIsoDays(startDate, endDate) + 1;
      if (days < 1) {
        return res.status(400).json({ error: "End date must be on or after the start date." });
      }

      let requestEntry;
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member record not found."), { status: 404 });
        if (member.frozen) throw Object.assign(new Error("This membership is already frozen."), { status: 400 });

        const maxFreezeDays = boundedInt(stored.state.settings?.maxFreezeDays, 30, 1, 120);
        if (days > maxFreezeDays) {
          throw Object.assign(new Error(`Maximum freeze duration is ${maxFreezeDays} days.`), { status: 400 });
        }

        const list = Array.isArray(stored.state.records?.freezeRequests) ? [...stored.state.records.freezeRequests] : [];
        if (list.some((fr) => fr.memberId === targetMemberId && fr.status === "Pending")) {
          throw Object.assign(new Error("There is already a pending freeze request for this membership."), { status: 409 });
        }

        requestEntry = {
          id: `frz_${randomUUID().slice(0, 12)}`,
          memberId: member.id,
          memberName: member.name,
          startDate,
          endDate,
          days,
          reason,
          status: "Pending",
          createdAt: nowIso(),
          reviewedAt: null,
          reviewedBy: null,
          decisionNote: "",
        };
        stored.state.records = { ...(stored.state.records || {}), freezeRequests: [requestEntry, ...list].slice(0, 5000) };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "freeze",
            summary: `Freeze request (${days}d) submitted by ${member.name}`,
            actor: session.name || session.email,
            role: session.role,
            at: nowIso(),
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), nowIso(), session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `Submitted freeze request (${days}d) for ${member.id}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, request: requestEntry, revision: rev });
    } catch (err) { next(err); }
  });

  app.post("/api/freeze-requests/:id/review", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Only owners and managers can approve or decline freeze requests." });
      }
      const decision = req.body?.decision === "approve" ? "Approved" : req.body?.decision === "decline" ? "Declined" : null;
      if (!decision) return res.status(400).json({ error: "Invalid review decision." });
      const decisionNote = String(req.body?.note || "").trim().slice(0, 200);

      let updatedRequest;
      let rev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const list = Array.isArray(stored.state.records?.freezeRequests) ? [...stored.state.records.freezeRequests] : [];
        const idx = list.findIndex((fr) => fr.id === req.params.id);
        if (idx === -1) throw Object.assign(new Error("Freeze request not found."), { status: 404 });
        const fr = list[idx];
        if (fr.status !== "Pending") {
          throw Object.assign(new Error(`This request has already been ${fr.status.toLowerCase()}.`), { status: 409 });
        }

        const stamp = nowIso();
        updatedRequest = {
          ...fr,
          status: decision,
          reviewedAt: stamp,
          reviewedBy: session.name || session.email || session.role,
          decisionNote,
        };
        list[idx] = updatedRequest;
        stored.state.records = { ...(stored.state.records || {}), freezeRequests: list };

        if (decision === "Approved") {
          const mIdx = stored.state.members.findIndex((m) => m.id === fr.memberId);
          if (mIdx !== -1) {
            const member = stored.state.members[mIdx];
            const nextEnd = member.endDate ? addIsoDays(member.endDate, fr.days) : addIsoDays(fr.endDate, 0);
            stored.state.members[mIdx] = {
              ...member,
              frozen: true,
              frozenAt: stamp,
              frozenReason: fr.reason || `Approved freeze (${fr.startDate} to ${fr.endDate})`,
              endDate: nextEnd,
            };
          }
        }

        stored.state.activity = [
          {
            id: randomUUID(),
            type: "freeze",
            summary: `${decision} ${fr.days}d freeze request for ${fr.memberName}`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
        await audit(session.gym_id, session.user_id, `${decision} freeze request ${fr.id} for ${fr.memberId}`);
      });
      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, request: updatedRequest, revision: rev });
    } catch (err) { next(err); }
  });

  // Member/Staff Class Seat Booking & Auto-Waitlist Promotion
  app.post("/api/classes/:id/book", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const classId = String(req.params.id || "").trim();
      const canBookForOthers = ["admin", "manager", "trainer", "frontdesk"].includes(session.role);
      if (session.role !== "member" && !canBookForOthers) {
        return res.status(403).json({ error: "Not authorized to book classes." });
      }
      const targetMemberId = session.role === "member" ? session.member_id : String(req.body?.memberId || session.member_id || "").trim();
      if (!classId || !targetMemberId) return res.status(400).json({ error: "Class and member are required." });

      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || "")) ? String(req.body.date) : dateForGym();
      let booking = null;
      let rev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member record not found."), { status: 404 });
        const classes = Array.isArray(stored.state.records?.classes) ? stored.state.records.classes : [];
        const cls = classes.find((c) => c.id === classId);
        if (!cls) throw Object.assign(new Error("Class not found."), { status: 404 });

        const bookings = Array.isArray(stored.state.records?.classBookings) ? [...stored.state.records.classBookings] : [];
        const existing = bookings.find((b) => b.classId === classId && b.memberId === member.id && b.date === date);
        if (existing) {
          throw Object.assign(new Error(`Already ${existing.status === "Waitlisted" ? "on the waitlist" : "booked"} for this class.`), { status: 409 });
        }

        const cap = Math.max(1, Number(cls.capacity || 20) || 20);
        const confirmedCount = bookings.filter((b) => b.classId === classId && b.date === date && b.status !== "Waitlisted").length;
        const status = confirmedCount < cap ? "Confirmed" : "Waitlisted";
        const stamp = nowIso();
        booking = {
          id: randomUUID(),
          classId: cls.id,
          className: String(cls.name || "Class"),
          memberId: member.id,
          memberName: member.name,
          date,
          status,
          createdAt: stamp,
        };
        stored.state.records = {
          ...(stored.state.records || {}),
          classBookings: [booking, ...bookings].slice(0, 10000),
        };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "class",
            summary: `${member.name} ${status === "Waitlisted" ? "joined waitlist for" : "booked"} ${booking.className} (${date})`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
      });

      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, booking, revision: rev });
    } catch (err) { next(err); }
  });

  app.delete("/api/classes/:id/book", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const classId = String(req.params.id || "").trim();
      const canCancelForOthers = ["admin", "manager", "trainer", "frontdesk"].includes(session.role);
      if (session.role !== "member" && !canCancelForOthers) {
        return res.status(403).json({ error: "Not authorized to cancel class bookings." });
      }
      const targetMemberId = session.role === "member" ? session.member_id : String(req.query?.memberId || req.body?.memberId || session.member_id || "").trim();
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.date || req.body?.date || "")) ? String(req.query?.date || req.body?.date) : dateForGym();
      if (!classId || !targetMemberId) return res.status(400).json({ error: "Class and member are required." });

      let promotedMemberName = "";
      let rev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const bookings = Array.isArray(stored.state.records?.classBookings) ? [...stored.state.records.classBookings] : [];
        const idx = bookings.findIndex((b) => b.classId === classId && b.memberId === targetMemberId && b.date === date);
        if (idx === -1) throw Object.assign(new Error("Booking not found."), { status: 404 });
        const removed = bookings[idx];
        bookings.splice(idx, 1);

        if (removed.status !== "Waitlisted") {
          const waitIdx = bookings
            .map((b, i) => ({ b, i }))
            .filter(({ b }) => b.classId === classId && b.date === date && b.status === "Waitlisted")
            .sort((a, b) => String(a.b.createdAt || "").localeCompare(String(b.b.createdAt || "")))[0]?.i;
          if (waitIdx !== undefined) {
            bookings[waitIdx] = { ...bookings[waitIdx], status: "Confirmed" };
            promotedMemberName = String(bookings[waitIdx].memberName || "");
          }
        }

        const stamp = nowIso();
        stored.state.records = { ...(stored.state.records || {}), classBookings: bookings };
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
      });

      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, promotedMemberName, revision: rev });
    } catch (err) { next(err); }
  });

  // Member Digital ID Card QR (authenticated, ownership-scoped)
  app.get("/api/members/:id/card-qr.svg", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      const memberId = String(req.params.id || "").trim();
      if (session.role === "member" && session.member_id !== memberId) {
        return res.status(403).json({ error: "Access denied." });
      }
      const stored = await getStoredState(session.gym_id);
      const member = stored.state.members.find((m) => m.id === memberId);
      if (!member) return res.status(404).json({ error: "Member not found." });
      const payload = `BDF-ID:${member.memberCode || member.id}`;
      const svg = await QRCode.toString(payload, {
        type: "svg",
        margin: 1,
        width: 240,
        color: { dark: "#090909", light: "#FFFFFF" },
      });
      res.setHeader("Cache-Control", "no-store");
      res.type("image/svg+xml").send(svg);
    } catch (err) { next(err); }
  });

  // Member One-Tap Renewal Request (records cleanly into joinRequests for front desk follow-up)
  app.post("/api/member-renewal-request", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const canSubmitForOthers = ["admin", "manager", "frontdesk"].includes(session.role);
      if (session.role !== "member" && !canSubmitForOthers) {
        return res.status(403).json({ error: "Not authorized to submit renewal requests." });
      }
      if (!checkRateLimit(actionAttempts, `renewal_req:${session.user_id}`, 10, 15 * 60_000)) {
        return res.status(429).json({ error: "Too many renewal requests. Please wait a few minutes." });
      }
      const targetMemberId = session.role === "member" ? session.member_id : String(req.body?.memberId || session.member_id || "").trim();
      const planName = String(req.body?.planName || "").trim().slice(0, 60);
      const note = String(req.body?.note || "").trim().slice(0, 240);
      if (!targetMemberId || !planName) return res.status(400).json({ error: "Member and plan are required." });

      let entry = null;
      let rev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member not found."), { status: 404 });
        const stamp = nowIso();
        entry = {
          id: randomUUID(),
          type: "renewal",
          name: member.name,
          phone: member.phone || "",
          email: member.email || "",
          plan: planName,
          branch: member.branch || stored.state.settings?.activeBranch || "Main Branch",
          preferredDate: dateForGym(),
          notes: note || `Renewal request for ${planName}`,
          status: "New",
          createdAt: stamp,
        };
        const current = Array.isArray(stored.state.records?.joinRequests) ? stored.state.records.joinRequests : [];
        stored.state.records = {
          ...(stored.state.records || {}),
          joinRequests: [entry, ...current].slice(0, 5000),
        };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "renewal",
            summary: `${member.name} requested renewal on ${planName}`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
      });

      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, request: entry, revision: rev });
    } catch (err) { next(err); }
  });

  // Member UPI Payment Screenshot Proof Upload (anti-cheat: required UTR, duplicate UTR block, magic-byte check)
  app.post("/api/member-payment-proof", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      const canSubmitForOthers = roleCanManagePayments(session);
      if (session.role !== "member" && !canSubmitForOthers) {
        return res.status(403).json({ error: "Not authorized to upload payment proof." });
      }
      if (!checkRateLimit(actionAttempts, `payment_proof:${session.user_id}`, 10, 15 * 60_000)) {
        return res.status(429).json({ error: "Too many screenshot uploads. Please wait a few minutes." });
      }
      const targetMemberId = session.role === "member" ? session.member_id : String(req.body?.memberId || session.member_id || "").trim();
      const amount = Number(req.body?.amount);
      const plan = String(req.body?.plan || "").trim().slice(0, 60);
      const rawUtr = String(req.body?.utr || "").trim().toUpperCase().replace(/\s+/g, "");
      const note = String(req.body?.note || "").trim().slice(0, 200);
      const screenshotDataUrl = verifyRasterProofDataUrl(req.body?.screenshotDataUrl, 450000);

      if (!targetMemberId) return res.status(400).json({ error: "Member account is required." });
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
        return res.status(400).json({ error: "Enter a valid payment amount." });
      }
      if (!/^[A-Z0-9-]{6,40}$/.test(rawUtr)) {
        return res.status(400).json({ error: "Enter a valid 6–40 character UTR / UPI reference number." });
      }
      if (!screenshotDataUrl) {
        return res.status(400).json({ error: "Upload a valid JPEG, PNG, or WebP payment screenshot (max ~330 KB compressed)." });
      }

      let proof = null;
      let rev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const member = stored.state.members.find((m) => m.id === targetMemberId);
        if (!member) throw Object.assign(new Error("Member not found."), { status: 404 });

        const existing = Array.isArray(stored.state.records?.paymentProofs) ? stored.state.records.paymentProofs : [];
        const dup = existing.find(
          (item) =>
            String(item?.utr || "").toUpperCase().replace(/\s+/g, "") === rawUtr &&
            item?.status !== "Rejected",
        );
        if (dup) {
          throw Object.assign(
            new Error("This UTR / UPI reference number has already been submitted."),
            { status: 409 },
          );
        }

        const stamp = nowIso();
        proof = {
          id: `prf_${randomUUID().slice(0, 12)}`,
          memberId: member.id,
          memberName: member.name,
          memberPhone: member.phone || "",
          amount: Math.round(amount * 100) / 100,
          plan: plan || member.plan || "Membership Fee",
          utr: rawUtr,
          note,
          screenshotDataUrl,
          status: "Pending",
          createdAt: stamp,
        };
        stored.state.records = {
          ...(stored.state.records || {}),
          paymentProofs: [proof, ...existing].slice(0, 1000),
        };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "payment-proof",
            summary: `${member.name} uploaded UPI payment proof (₹${proof.amount}, UTR ${rawUtr})`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];
        rev = stored.revision + 1;
        const update = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
        if (Number(update?.changes) !== 1) {
          throw Object.assign(new Error("Gym data changed on another device. Please try again."), { status: 409 });
        }
        await audit(session.gym_id, session.user_id, `Submitted UPI payment proof ${proof.id} (UTR ${rawUtr}) for ${member.id}`);
      });

      broadcastState(session.gym_id, rev, session.user_id);
      res.status(201).json({ ok: true, proof, revision: rev });
    } catch (err) { next(err); }
  });

  // Staff/Admin approve or reject uploaded UPI payment screenshot
  app.post("/api/payment-proofs/:id/review", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!roleCanManagePayments(session)) {
        return res.status(403).json({ error: "Not authorized to verify payment screenshots." });
      }
      const proofId = String(req.params.id || "").trim();
      const decision = String(req.body?.decision || "").trim();
      const decisionNote = String(req.body?.note || "").trim().slice(0, 200);
      if (!["Approved", "Rejected"].includes(decision)) {
        return res.status(400).json({ error: "Decision must be Approved or Rejected." });
      }

      let updatedProof = null;
      let createdPayment = null;
      let rev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const list = Array.isArray(stored.state.records?.paymentProofs) ? [...stored.state.records.paymentProofs] : [];
        const idx = list.findIndex((p) => p.id === proofId);
        if (idx === -1) throw Object.assign(new Error("Payment proof not found."), { status: 404 });
        const proof = list[idx];
        if (proof.status !== "Pending") {
          throw Object.assign(new Error(`This payment proof is already ${proof.status}.`), { status: 409 });
        }

        const stamp = nowIso();
        const paymentDate = dateForGym(new Date(stamp));
        const nextProof = {
          ...proof,
          status: decision,
          decisionNote,
          reviewedBy: session.name || session.email,
          reviewedAt: stamp,
        };

        if (decision === "Approved") {
          const member = stored.state.members.find((m) => m.id === proof.memberId);
          if (!member) throw Object.assign(new Error("Linked member record is no longer active."), { status: 404 });
          const settings = stored.state.settings || {};
          const invNum = `${settings.invoicePrefix || "BDF"}-${settings.nextInvoiceNumber || 1001}`;
          createdPayment = {
            id: `pay_${randomUUID().slice(0, 12)}`,
            invoiceNumber: invNum,
            memberId: member.id,
            memberName: member.name,
            amount: Number(proof.amount),
            method: "UPI",
            status: "Paid",
            incomeType: "Membership",
            date: paymentDate,
            plan: proof.plan || member.plan || "Membership Fee",
            note: `Verified screenshot · UTR ${proof.utr}${proof.note ? ` · ${proof.note}` : ""}`.slice(0, 180),
            createdAt: stamp,
          };
          nextProof.paymentId = createdPayment.id;
          nextProof.invoiceNumber = invNum;

          stored.state.payments = [createdPayment, ...(stored.state.payments || [])];
          stored.state.settings = {
            ...settings,
            nextInvoiceNumber: Number(settings.nextInvoiceNumber || 1001) + 1,
          };
          stored.state.members = stored.state.members.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  paid: Math.max(0, Number(m.paid || 0) + Number(proof.amount)),
                  pending: Math.max(0, Number(m.pending || 0) - Number(proof.amount)),
                }
              : m,
          );
        }

        list[idx] = nextProof;
        stored.state.records = { ...(stored.state.records || {}), paymentProofs: list };
        stored.state.activity = [
          {
            id: randomUUID(),
            type: "payment-proof",
            summary:
              decision === "Approved"
                ? `Approved ₹${proof.amount} UPI proof (UTR ${proof.utr}) for ${proof.memberName}`
                : `Rejected UPI proof (UTR ${proof.utr}) for ${proof.memberName}`,
            actor: session.name || session.email,
            role: session.role,
            at: stamp,
          },
          ...(stored.state.activity || []).slice(0, 499),
        ];

        updatedProof = nextProof;
        rev = stored.revision + 1;
        const update = await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(stored.state)), stamp, session.gym_id, stored.revision);
        if (Number(update?.changes) !== 1) {
          throw Object.assign(new Error("Gym data changed on another device. Please try again."), { status: 409 });
        }
        await audit(session.gym_id, session.user_id, `${decision} UPI payment proof ${proof.id} (UTR ${proof.utr})`);
      });

      broadcastState(session.gym_id, rev, session.user_id);
      res.json({ ok: true, proof: updatedProof, payment: createdPayment, revision: rev });
    } catch (err) { next(err); }
  });

  // PhonePe Authenticated Endpoints
  app.get("/api/payments/phonepe/status", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      res.json({ configured: phonePe.isConfigured(), env: process.env.PHONEPE_ENV === "production" ? "production" : "sandbox" });
    } catch (err) { next(err); }
  });

  app.post("/api/payments/phonepe/orders", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!phonePe.isConfigured()) {
        return res.status(503).json({ error: "PhonePe checkout is not configured on the server yet." });
      }
      if (session.role !== "member" && !roleCanManagePayments(session)) {
        return res.status(403).json({ error: "This account cannot initiate payments." });
      }
      if (!checkRateLimit(actionAttempts, `phonepe_order:${session.user_id}`, 15, 10 * 60_000)) {
        return res.status(429).json({ error: "Too many payment attempts. Please wait a few minutes." });
      }
      const memberId = session.role === "member" ? session.member_id : String(req.body?.memberId || "");
      if (!memberId) return res.status(400).json({ error: "Choose a member first." });
      const stored = await getStoredState(session.gym_id);
      if (!stored.state.members.some((m) => m.id === memberId)) {
        return res.status(404).json({ error: "Member not found." });
      }
      const amountRupees = session.role === "member"
        ? stored.state.payments.filter((p) => p.memberId === memberId && String(p.status || "").toLowerCase() === "due").reduce((sum, p) => sum + Number(p.amount), 0)
        : Number(req.body?.amount);
      if (!Number.isSafeInteger(amountRupees) || amountRupees < 1 || amountRupees > 100_000_000) {
        return res.status(400).json({ error: "Enter a valid whole-rupee amount." });
      }
      const merchantOrderId = `BDF-${randomUUID().replaceAll("-", "")}`;
      const amountPaise = amountRupees * 100;
      const now = nowIso();
      await database.prepare(
        "INSERT INTO phonepe_orders(merchant_order_id,gym_id,member_id,amount,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
      ).run(merchantOrderId, session.gym_id, memberId, amountPaise, "pending", now, now);
      const redirectUrl = `${requestOrigin(req)}/app?phonepeOrder=${encodeURIComponent(merchantOrderId)}`;
      const checkout = await phonePe.createCheckout({ merchantOrderId, amount: amountPaise, redirectUrl });
      await database.prepare("UPDATE phonepe_orders SET redirect_url=?,updated_at=? WHERE merchant_order_id=?")
        .run(checkout.redirectUrl, nowIso(), merchantOrderId);
      await audit(session.gym_id, session.user_id, `Started PhonePe checkout (${merchantOrderId})`);
      res.status(201).json({ checkoutUrl: checkout.redirectUrl, merchantOrderId });
    } catch (err) { next(err); }
  });

  app.get("/api/payments/phonepe/orders/:orderId", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      let order = await database.prepare("SELECT * FROM phonepe_orders WHERE merchant_order_id=? AND gym_id=?").get(req.params.orderId, session.gym_id);
      if (!order) return res.status(404).json({ error: "Order not found." });
      if (session.role === "member" && order.member_id !== session.member_id) return res.status(404).json({ error: "Order not found." });
      if (order.status === "pending" && phonePe.isConfigured()) {
        const st = await phonePe.getOrderStatus(order.merchant_order_id);
        order = await reconcilePhonePeOrder(order.merchant_order_id, st);
      }
      res.json({ merchantOrderId: order.merchant_order_id, status: order.status, amount: Number(order.amount) / 100 });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // Physical Biometric Devices Management (admin/manager)
  // -------------------------------------------------------
  app.get("/api/devices/adapters", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Device settings restricted." });
      res.json({ adapters: BIOMETRIC_ADAPTERS });
    } catch (err) { next(err); }
  });

  app.get("/api/devices", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Device settings restricted." });
      const devices = await database.prepare(
        "SELECT id,name,vendor,model,protocol,serial_number,location,status,last_heartbeat,created_at,revoked_at FROM biometric_devices WHERE gym_id=? ORDER BY created_at DESC",
      ).all(session.gym_id);
      const events = await database.prepare(
        "SELECT id,device_id,event_id,external_user_id,member_id,event_time,verification_method,status,reason,created_at FROM device_attendance_events WHERE gym_id=? ORDER BY created_at DESC LIMIT 50",
      ).all(session.gym_id);
      res.json({ devices, events });
    } catch (err) { next(err); }
  });

  app.post("/api/devices", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can register biometric devices." });
      if (!requireCsrf(req, res, session)) return;
      const name = String(req.body?.name || "").trim().slice(0, 80);
      const vendor = String(req.body?.vendor || "generic").trim().slice(0, 60);
      const model = String(req.body?.model || "").trim().slice(0, 80);
      const protocol = String(req.body?.protocol || "generic-webhook").trim();
      const serialNumber = String(req.body?.serialNumber || "").trim().slice(0, 80);
      const location = String(req.body?.location || "").trim().slice(0, 80);
      if (!name) return res.status(400).json({ error: "Enter a device name." });
      const validProtocol = BIOMETRIC_ADAPTERS.some((a) => a.id === protocol) ? protocol : "generic-webhook";
      if (validProtocol === "zkteco-push") {
        if (!isValidDeviceSerial(serialNumber)) {
          return res.status(400).json({ error: "Enter a valid ZKTeco serial number (4–64 letters, digits, hyphens, dots, or underscores)." });
        }
        const existingSerial = await database.prepare(
          "SELECT id FROM biometric_devices WHERE serial_number=? AND revoked_at IS NULL",
        ).get(serialNumber);
        if (existingSerial) {
          return res.status(409).json({ error: "This device serial number is already registered and active." });
        }
      }
      const { rawKey, keyHash } = generateDeviceApiKey();
      const id = randomUUID();
      const now = nowIso();
      await database.prepare(`
        INSERT INTO biometric_devices(id,gym_id,name,vendor,model,protocol,serial_number,location,api_key_hash,status,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,'pending_config',?)
      `).run(id, session.gym_id, name, vendor, model, validProtocol, serialNumber, location, keyHash, now);
      await audit(session.gym_id, session.user_id, `Registered attendance device: ${name}`);
      res.status(201).json({
        device: { id, name, vendor, model, protocol: validProtocol, serial_number: serialNumber, location, status: "pending_config", created_at: now },
        oneTimeApiKey: rawKey,
      });
    } catch (err) { next(err); }
  });

  app.post("/api/devices/:id/revoke", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can revoke devices." });
      if (!requireCsrf(req, res, session)) return;
      const now = nowIso();
      const result = await database.prepare(
        "UPDATE biometric_devices SET status='revoked', api_key_hash=NULL, revoked_at=? WHERE id=? AND gym_id=?",
      ).run(now, req.params.id, session.gym_id);
      if (Number(result.changes) !== 1) return res.status(404).json({ error: "Device not found." });
      await audit(session.gym_id, session.user_id, `Revoked attendance device ${req.params.id}`);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  // -------------------------------------------------------
  // WhatsApp Business Center Endpoints
  // -------------------------------------------------------
  app.get("/api/whatsapp/status", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) {
        return res.status(403).json({ error: "WhatsApp access restricted." });
      }
      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      res.json({
        configured: isWhatsAppReady(cfg),
        cloudApiEnabled: cfg.cloudApiEnabled,
        hasAccessToken: cfg.hasEnvToken,
        hasWebhookVerifyToken: cfg.hasWebhookVerifyToken,
        phoneNumberId: cfg.phoneNumberId,
        wabaId: cfg.wabaId,
        templateName: cfg.templateName,
        templateLanguage: cfg.templateLanguage,
        defaultCountryCode: cfg.countryCode,
        graphVersion: cfg.graphVersion,
      });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/stats", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.json({ sent: 0, delivered: 0, failed: 0, unread: 0 });
      const sent = await database.prepare("SELECT COUNT(*) AS c FROM whatsapp_messages WHERE gym_id=? AND direction='outbound'").get(session.gym_id);
      const delivered = await database.prepare("SELECT COUNT(*) AS c FROM whatsapp_messages WHERE gym_id=? AND status IN ('delivered','read')").get(session.gym_id);
      const failed = await database.prepare("SELECT COUNT(*) AS c FROM whatsapp_messages WHERE gym_id=? AND status='failed'").get(session.gym_id);
      const unread = await database.prepare("SELECT COUNT(*) AS c FROM whatsapp_messages WHERE gym_id=? AND direction='inbound' AND is_read=0").get(session.gym_id);
      const pendingCampaigns = await database.prepare("SELECT COUNT(*) AS c FROM whatsapp_campaigns WHERE gym_id=? AND status IN ('scheduled','sending')").get(session.gym_id);
      res.json({
        sent: Number(sent?.c || 0),
        delivered: Number(delivered?.c || 0),
        failed: Number(failed?.c || 0),
        unread: Number(unread?.c || 0),
        pendingCampaigns: Number(pendingCampaigns?.c || 0),
      });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/conversations", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      const rows = await database.prepare(`
        SELECT * FROM whatsapp_messages WHERE gym_id=? ORDER BY created_at DESC LIMIT 500
      `).all(session.gym_id);
      const convMap = new Map();
      for (const msg of rows) {
        if (!convMap.has(msg.phone)) {
          convMap.set(msg.phone, {
            phone: msg.phone,
            memberId: msg.member_id,
            contactName: msg.contact_name || msg.phone,
            lastMessage: msg.body,
            lastStatus: msg.status,
            lastDirection: msg.direction,
            lastAt: msg.created_at,
            assignedTo: msg.assigned_to || null,
            unreadCount: 0,
            totalMessages: 0,
          });
        }
        const conv = convMap.get(msg.phone);
        conv.totalMessages += 1;
        if (msg.direction === "inbound" && msg.is_read === 0) conv.unreadCount += 1;
      }
      res.json({ conversations: [...convMap.values()] });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/conversations/:phone/messages", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      const phone = String(req.params.phone || "").replace(/\D/g, "");
      if (phone.length < 8 || phone.length > 15) return res.status(400).json({ error: "Invalid phone number." });
      await database.prepare("UPDATE whatsapp_messages SET is_read=1 WHERE gym_id=? AND phone=? AND direction='inbound'").run(session.gym_id, phone);
      const messages = await database.prepare(
        "SELECT * FROM whatsapp_messages WHERE gym_id=? AND phone=? ORDER BY created_at ASC LIMIT 300",
      ).all(session.gym_id, phone);
      res.json({ messages });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/conversations/:phone/assign", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      const phone = String(req.params.phone || "").replace(/\D/g, "");
      if (phone.length < 8 || phone.length > 15) return res.status(400).json({ error: "Invalid phone number." });
      const assignedTo = req.body?.assignedTo ? String(req.body.assignedTo).slice(0, 80) : null;
      await database.prepare("UPDATE whatsapp_messages SET assigned_to=? WHERE gym_id=? AND phone=?").run(assignedTo, session.gym_id, phone);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/send", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });

      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      const stored = await getStoredState(session.gym_id);
      const memberId = req.body?.memberId ? String(req.body.memberId) : null;
      let member = memberId ? stored.state.members.find((m) => m.id === memberId) : null;
      const candidatePhone = member ? member.phone : String(req.body?.phone || "");
      const recipient = normalizeWhatsAppPhone(candidatePhone, cfg.countryCode);
      if (!recipient) return res.status(400).json({ error: "Enter a valid phone number with country code." });
      if (!member) {
        member = stored.state.members.find((m) => normalizeWhatsAppPhone(m.phone, cfg.countryCode) === recipient) || null;
      }
      if (member && member.whatsappOptIn !== true) {
        return res.status(403).json({ error: "This member has not opted in to WhatsApp messages. Record consent on their profile first." });
      }

      const body = String(req.body?.body || "").trim().slice(0, 4096);
      const templateName = req.body?.templateName ? String(req.body.templateName).trim().slice(0, 120) : null;
      const templateParams = Array.isArray(req.body?.templateParams)
        ? req.body.templateParams.slice(0, 10).map((p) => String(p ?? "").slice(0, 1024))
        : [];
      if (!body && !templateName) return res.status(400).json({ error: "Message text or template is required." });

      const now = nowIso();
      const id = randomUUID();
      if (!isWhatsAppReady(cfg)) {
        // Persist honestly as draft — NEVER fake delivery when Cloud API is not configured!
        await database.prepare(`
          INSERT INTO whatsapp_messages(
            id,gym_id,member_id,phone,contact_name,direction,message_type,template_name,body,status,error_message,created_at,updated_at
          ) VALUES(?,?,?,?,?,'outbound',?,?,?,'draft','Cloud API not enabled on server — saved as draft',?,?)
        `).run(id, session.gym_id, member?.id || null, recipient, member?.name || req.body?.contactName || recipient, templateName ? "template" : "text", templateName, body || `[Template: ${templateName}]`, now, now);
        return res.status(200).json({
          ok: true,
          id,
          status: "draft",
          delivered: false,
          waLink: `https://wa.me/${recipient}?text=${encodeURIComponent(body || "")}`,
          message: "Saved as draft because Meta WhatsApp Cloud API is not yet enabled on the server. Open the WhatsApp link to send manually.",
        });
      }

      try {
        const wamid = templateName
          ? await sendTemplateMessage(cfg, { recipient, templateName, languageCode: req.body?.languageCode || cfg.templateLanguage, bodyParams: templateParams })
          : await sendTextMessage(cfg, { recipient, body });
        await database.prepare(`
          INSERT INTO whatsapp_messages(
            id,gym_id,member_id,phone,contact_name,direction,message_type,template_name,body,wamid,status,sent_at,created_at,updated_at
          ) VALUES(?,?,?,?,?,'outbound',?,?,?,?, 'accepted',?,?,?)
        `).run(id, session.gym_id, member?.id || null, recipient, member?.name || req.body?.contactName || recipient, templateName ? "template" : "text", templateName, body || `[Template: ${templateName}]`, wamid, now, now, now);
        await audit(session.gym_id, session.user_id, `Sent WhatsApp message to ${recipient}`);
        res.status(202).json({ ok: true, id, wamid, status: "accepted", message: "Accepted by Meta Cloud API. Delivery status updates via webhook." });
      } catch (err) {
        await database.prepare(`
          INSERT INTO whatsapp_messages(
            id,gym_id,member_id,phone,contact_name,direction,message_type,template_name,body,status,error_code,error_message,created_at,updated_at
          ) VALUES(?,?,?,?,?,'outbound',?,?,?,'failed',?,?,?,?)
        `).run(id, session.gym_id, member?.id || null, recipient, member?.name || req.body?.contactName || recipient, templateName ? "template" : "text", templateName, body || `[Template: ${templateName}]`, String(err.code || ""), String(err.message).slice(0, 240), now, now);
        throw err;
      }
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/membership-card", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can send membership cards via Cloud API." });
      if (!requireCsrf(req, res, session)) return;
      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      const stored = await getStoredState(session.gym_id);
      const member = stored.state.members.find((m) => m.id === String(req.body?.memberId || ""));
      if (!member) return res.status(404).json({ error: "Member not found." });
      if (member.whatsappOptIn !== true) return res.status(403).json({ error: "Member has not opted in to WhatsApp messages." });
      const recipient = normalizeWhatsAppPhone(member.phone, cfg.countryCode);
      if (!recipient) return res.status(400).json({ error: "Invalid phone number." });
      const match = String(req.body?.cardImageDataUrl || "").match(/^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/);
      if (!match) return res.status(400).json({ error: "Valid PNG image data URL is required." });
      const imageBytes = Buffer.from(match[1], "base64");
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (imageBytes.length < 8 || imageBytes.length > 5 * 1024 * 1024 || !imageBytes.subarray(0, 8).equals(pngMagic)) {
        return res.status(400).json({ error: "Membership card must be a valid PNG image under 5 MB." });
      }
      if (!isWhatsAppReady(cfg)) return res.status(503).json({ error: "WhatsApp Cloud API is not enabled on the server." });
      const wamid = await sendMembershipCard(cfg, { recipient, memberName: member.name, plan: member.plan, imageBytes });
      const now = nowIso();
      await database.prepare(`
        INSERT INTO whatsapp_messages(
          id,gym_id,member_id,phone,contact_name,direction,message_type,template_name,body,wamid,status,sent_at,created_at,updated_at
        ) VALUES(?,?,?,?,?,'outbound','template',?,?,?,'accepted',?,?,?)
      `).run(randomUUID(), session.gym_id, member.id, recipient, member.name, cfg.templateName, `Membership card sent (${member.plan})`, wamid, now, now, now);
      await audit(session.gym_id, session.user_id, `Sent membership card WhatsApp template for ${member.id}`);
      res.status(202).json({ accepted: true, messageId: wamid });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/templates", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "WhatsApp access restricted." });
      await seedWhatsAppDefaultsSafe(session.gym_id);
      const templates = await database.prepare(
        "SELECT * FROM whatsapp_templates WHERE gym_id=? ORDER BY status='APPROVED' DESC, name ASC",
      ).all(session.gym_id);
      res.json({ templates });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/templates", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      if (!requireCsrf(req, res, session)) return;
      const name = String(req.body?.name || "").toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 80);
      const category = ["UTILITY", "MARKETING", "AUTHENTICATION"].includes(req.body?.category) ? req.body.category : "UTILITY";
      const language = String(req.body?.language || "en").slice(0, 10);
      const headerType = ["NONE", "IMAGE", "TEXT"].includes(req.body?.headerType) ? req.body.headerType : "NONE";
      const bodyText = String(req.body?.bodyText || "").trim().slice(0, 1024);
      const variables = Array.isArray(req.body?.variables) ? req.body.variables.map(String) : [];
      if (!name || !bodyText) return res.status(400).json({ error: "Template name and body are required." });
      const now = nowIso();
      const id = randomUUID();
      await database.prepare(`
        INSERT INTO whatsapp_templates(id,gym_id,name,category,language,status,header_type,body_text,variables_json,updated_at)
        VALUES(?,?,?,?,?,'DRAFT',?,?,?,?)
      `).run(id, session.gym_id, name, category, language, headerType, bodyText, JSON.stringify(variables), now);
      res.status(201).json({ id, name, category, language, status: "DRAFT", header_type: headerType, body_text: bodyText, variables_json: JSON.stringify(variables), updated_at: now });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/templates/sync", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Admin only." });
      if (!requireCsrf(req, res, session)) return;
      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      if (!isWhatsAppReady(cfg) || !cfg.wabaId) {
        return res.status(503).json({ error: "Configure WHATSAPP_ACCESS_TOKEN, Phone Number ID, and WABA ID on the server to sync approved templates." });
      }
      const metaTemplates = await syncMetaTemplates(cfg, cfg.wabaId);
      const now = nowIso();
      let synced = 0;
      for (const tpl of metaTemplates) {
        const bodyComp = (tpl.components || []).find((c) => c.type === "BODY");
        const headerComp = (tpl.components || []).find((c) => c.type === "HEADER");
        const exists = await database.prepare("SELECT id FROM whatsapp_templates WHERE gym_id=? AND name=? AND language=?").get(session.gym_id, tpl.name, tpl.language || "en");
        if (exists) {
          await database.prepare("UPDATE whatsapp_templates SET meta_id=?,category=?,status=?,header_type=?,body_text=?,updated_at=? WHERE id=?")
            .run(tpl.id || null, tpl.category || "UTILITY", tpl.status || "PENDING", headerComp?.format || "NONE", bodyComp?.text || "", now, exists.id);
        } else {
          await database.prepare(`
            INSERT INTO whatsapp_templates(id,gym_id,meta_id,name,category,language,status,header_type,body_text,variables_json,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,'[]',?)
          `).run(randomUUID(), session.gym_id, tpl.id || null, tpl.name, tpl.category || "UTILITY", tpl.language || "en", tpl.status || "PENDING", headerComp?.format || "NONE", bodyComp?.text || "", now);
        }
        synced += 1;
      }
      res.json({ ok: true, synced });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/automations", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "WhatsApp access restricted." });
      await seedWhatsAppDefaultsSafe(session.gym_id);
      const automations = await database.prepare(
        "SELECT * FROM whatsapp_automations WHERE gym_id=? ORDER BY name ASC",
      ).all(session.gym_id);
      res.json({ automations });
    } catch (err) { next(err); }
  });

  app.patch("/api/whatsapp/automations/:id", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      if (!requireCsrf(req, res, session)) return;
      const existing = await database.prepare("SELECT * FROM whatsapp_automations WHERE id=? AND gym_id=?").get(req.params.id, session.gym_id);
      if (!existing) return res.status(404).json({ error: "Automation not found." });
      const enabled = typeof req.body?.enabled === "boolean" ? (req.body.enabled ? 1 : 0) : existing.enabled;
      const customBody = typeof req.body?.customBody === "string" ? req.body.customBody.slice(0, 1024) : existing.custom_body;
      const templateName = typeof req.body?.templateName === "string" ? req.body.templateName.slice(0, 120) : existing.template_name;
      const timingOffsetHours = Number.isFinite(Number(req.body?.timingOffsetHours))
        ? Math.max(-720, Math.min(720, Number(req.body.timingOffsetHours)))
        : existing.timing_offset_hours;
      await database.prepare(
        "UPDATE whatsapp_automations SET enabled=?,custom_body=?,template_name=?,timing_offset_hours=?,updated_at=? WHERE id=?",
      ).run(enabled, customBody, templateName, timingOffsetHours, nowIso(), existing.id);
      await audit(session.gym_id, session.user_id, `${enabled ? "Enabled" : "Disabled"} WhatsApp automation: ${existing.name}`);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.get("/api/whatsapp/campaigns", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager", "frontdesk"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      const campaigns = await database.prepare(
        "SELECT * FROM whatsapp_campaigns WHERE gym_id=? ORDER BY created_at DESC LIMIT 100",
      ).all(session.gym_id);
      res.json({ campaigns });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/campaigns", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Only admins and managers can create campaigns." });
      if (!requireCsrf(req, res, session)) return;
      const name = String(req.body?.name || "").trim().slice(0, 100);
      const body = String(req.body?.body || "").trim().slice(0, 1024);
      const templateName = String(req.body?.templateName || "").trim().slice(0, 120);
      const targetFilter = ["all", "active", "expired", "expiring_7d"].includes(req.body?.targetFilter) ? req.body.targetFilter : "active";
      const planFilter = String(req.body?.planFilter || "all").trim().slice(0, 60);
      const rawScheduled = req.body?.scheduledAt ? String(req.body.scheduledAt) : "";
      const scheduledAt = rawScheduled && !Number.isNaN(Date.parse(rawScheduled)) ? new Date(rawScheduled).toISOString() : nowIso();
      if (!name || !body) return res.status(400).json({ error: "Campaign name and message body are required." });

      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      const stored = await getStoredState(session.gym_id);
      const today = dateForGym();
      const plus7 = dateForGym(new Date(Date.now() + 7 * 86400000));
      const matched = stored.state.members.filter((m) => {
        const statusOk = targetFilter === "all"
          || (targetFilter === "active" && !m.frozen && m.endDate >= today)
          || (targetFilter === "expired" && !m.frozen && m.endDate < today)
          || (targetFilter === "expiring_7d" && !m.frozen && m.endDate >= today && m.endDate <= plus7);
        const planOk = planFilter === "all" || m.plan === planFilter;
        return statusOk && planOk;
      });
      const optedIn = matched.filter((m) => m.whatsappOptIn === true);
      const skipped = matched.length - optedIn.length;
      const campaignId = randomUUID();
      const now = nowIso();
      await database.transaction(async () => {
        await database.prepare(`
          INSERT INTO whatsapp_campaigns(
            id,gym_id,name,template_name,body,target_filter,plan_filter,total_recipients,skipped_opt_out_count,status,scheduled_at,created_by,created_at,updated_at
          ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(campaignId, session.gym_id, name, templateName, body, targetFilter, planFilter, optedIn.length, skipped, isWhatsAppReady(cfg) ? "scheduled" : "draft", scheduledAt, session.user_id, now, now);
        for (const m of optedIn) {
          await database.prepare(
            "INSERT INTO whatsapp_campaign_recipients(id,campaign_id,member_id,phone,member_name,status) VALUES(?,?,?,?,?,'pending')",
          ).run(randomUUID(), campaignId, m.id, normalizeWhatsAppPhone(m.phone, cfg.countryCode) || m.phone, m.name);
        }
      });
      await audit(session.gym_id, session.user_id, `Created WhatsApp campaign: ${name} (${optedIn.length} opted-in, ${skipped} skipped)`);
      res.status(201).json({
        id: campaignId,
        totalRecipients: optedIn.length,
        skippedOptOut: skipped,
        status: isWhatsAppReady(cfg) ? "scheduled" : "draft",
      });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/campaigns/:id/cancel", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) return res.status(403).json({ error: "Not permitted." });
      if (!requireCsrf(req, res, session)) return;
      const result = await database.prepare(
        "UPDATE whatsapp_campaigns SET status='cancelled', updated_at=? WHERE id=? AND gym_id=? AND status IN ('draft','scheduled','paused')",
      ).run(nowIso(), req.params.id, session.gym_id);
      if (Number(result.changes) !== 1) return res.status(404).json({ error: "Campaign cannot be cancelled or not found." });
      await database.prepare("UPDATE whatsapp_campaign_recipients SET status='cancelled' WHERE campaign_id=? AND status='pending'").run(req.params.id);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.put("/api/whatsapp/settings", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can update WhatsApp settings." });
      if (!requireCsrf(req, res, session)) return;
      const wabaId = String(req.body?.wabaId || "").trim().replace(/\D/g, "").slice(0, 30);
      const phoneNumberId = String(req.body?.phoneNumberId || "").trim().replace(/\D/g, "").slice(0, 30);
      const templateLanguage = String(req.body?.templateLanguage || "en").trim().slice(0, 10);
      const countryCode = String(req.body?.defaultCountryCode || "91").trim().replace(/\D/g, "").slice(0, 4) || "91";
      const graphVersion = /^v\d+\.\d+$/.test(req.body?.graphVersion || "") ? req.body.graphVersion : "v22.0";
      const cardTemplate = String(req.body?.cardTemplate || "membership_card_thank_you").trim().slice(0, 80);
      const verifyHash = req.body?.webhookVerifyToken ? tokenHash(String(req.body.webhookVerifyToken).trim()) : null;
      const exists = await database.prepare("SELECT gym_id, webhook_verify_token_hash FROM whatsapp_settings WHERE gym_id=?").get(session.gym_id);
      const now = nowIso();
      if (exists) {
        await database.prepare(`
          UPDATE whatsapp_settings
          SET waba_id=?, phone_number_id=?, template_language=?, default_country_code=?, webhook_verify_token_hash=?, graph_version=?, card_template=?, updated_at=?
          WHERE gym_id=?
        `).run(wabaId, phoneNumberId, templateLanguage, countryCode, verifyHash || exists.webhook_verify_token_hash, graphVersion, cardTemplate, now, session.gym_id);
      } else {
        await database.prepare(`
          INSERT INTO whatsapp_settings(gym_id,waba_id,phone_number_id,template_language,default_country_code,webhook_verify_token_hash,graph_version,card_template,updated_at)
          VALUES(?,?,?,?,?,?,?,?,?)
        `).run(session.gym_id, wabaId, phoneNumberId, templateLanguage, countryCode, verifyHash, graphVersion, cardTemplate, now);
      }
      await audit(session.gym_id, session.user_id, "Updated WhatsApp Business configuration");
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  app.post("/api/whatsapp/test-connection", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Admin only." });
      if (!requireCsrf(req, res, session)) return;
      const cfg = await effectiveWhatsAppConfig(session.gym_id);
      if (!cfg.cloudApiEnabled || !cfg.accessToken || !cfg.phoneNumberId) {
        return res.status(503).json({
          connected: false,
          error: "Set WHATSAPP_CLOUD_API_ENABLED=true, WHATSAPP_ACCESS_TOKEN, and WHATSAPP_PHONE_NUMBER_ID in the server environment first.",
        });
      }
      const result = await testWhatsAppConnection(cfg);
      res.json({ connected: true, account: result });
    } catch (err) { next(err); }
  });

  // Backups export (admin only)
  app.get("/api/backup/export", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can export full backups." });
      const stored = await getStoredState(session.gym_id);
      await audit(session.gym_id, session.user_id, "Exported full JSON gym backup");
      res.setHeader("Content-Disposition", `attachment; filename="black-demon-fitness-backup-${dateForGym()}.json"`);
      res.json({ ...stored.state, exportedAt: nowIso(), revision: stored.revision });
    } catch (err) { next(err); }
  });

  // AES-256-GCM encrypted backup export (passphrase never stored)
  app.post("/api/backup/export-encrypted", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can export encrypted backups." });
      if (!checkRateLimit(actionAttempts, `backup_enc:${session.user_id}`, 10, 15 * 60_000)) {
        return res.status(429).json({ error: "Too many encrypted backup requests. Please wait a few minutes." });
      }
      const passphrase = String(req.body?.passphrase || "");
      if (passphrase.length < 10) {
        return res.status(400).json({ error: "Please use a backup passphrase of at least 10 characters." });
      }
      const stored = await getStoredState(session.gym_id);
      const plaintext = Buffer.from(JSON.stringify({ ...stored.state, exportedAt: nowIso(), revision: stored.revision }), "utf8");
      const salt = randomBytes(16);
      const iv = randomBytes(12);
      const key = await scrypt(passphrase, salt, 32);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const authTag = cipher.getAuthTag();
      const stamp = nowIso();
      await database.transaction(async () => {
        const fresh = await getStoredState(session.gym_id);
        const nextState = structuredClone(fresh.state);
        nextState.settings = { ...(nextState.settings || {}), dpdpEncryptedBackupVerifiedAt: stamp };
        const rev = fresh.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, fresh.revision);
      });
      await audit(session.gym_id, session.user_id, "Exported AES-256-GCM encrypted gym backup");
      res.json({
        format: "BDF_ENCRYPTED_BACKUP_V1",
        cipher: "aes-256-gcm",
        kdf: "scrypt",
        salt: salt.toString("base64"),
        iv: iv.toString("base64"),
        authTag: authTag.toString("base64"),
        ciphertext: ciphertext.toString("base64"),
        exportedAt: stamp,
      });
    } catch (err) { next(err); }
  });

  // Decrypt an encrypted backup file for restore (admin only; verifies GCM auth tag)
  app.post("/api/backup/decrypt", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Only administrators can restore backups." });
      if (!checkRateLimit(actionAttempts, `backup_dec:${session.user_id}`, 10, 15 * 60_000)) {
        return res.status(429).json({ error: "Too many decrypt attempts. Please wait 15 minutes." });
      }
      const pkg = req.body?.backup || {};
      const passphrase = String(req.body?.passphrase || "");
      if (pkg.format !== "BDF_ENCRYPTED_BACKUP_V1" || !pkg.salt || !pkg.iv || !pkg.authTag || !pkg.ciphertext) {
        return res.status(400).json({ error: "This file is not a valid encrypted backup." });
      }
      if (!passphrase) return res.status(400).json({ error: "Enter the backup passphrase to decrypt." });
      const salt = Buffer.from(String(pkg.salt), "base64");
      const iv = Buffer.from(String(pkg.iv), "base64");
      const authTag = Buffer.from(String(pkg.authTag), "base64");
      const ciphertext = Buffer.from(String(pkg.ciphertext), "base64");
      if (salt.length !== 16 || iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0 || ciphertext.length > 15_000_000) {
        return res.status(400).json({ error: "This backup file appears malformed or corrupted." });
      }
      const key = await scrypt(passphrase, salt, 32);
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(authTag);
      let parsed;
      try {
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
        parsed = JSON.parse(decrypted);
      } catch {
        return res.status(400).json({ error: "Incorrect passphrase or corrupted backup file." });
      }
      res.json({ ok: true, state: parsed });
    } catch (err) { next(err); }
  });

  // Member self-service personal data export (strictly scoped to own member record)
  app.get("/api/member/export", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can export personal member data." });
      }
      const stored = await getStoredState(session.gym_id);
      const personal = scopedState(stored.state, session);
      await audit(session.gym_id, session.user_id, "Exported own member personal data");
      res.setHeader("Content-Disposition", `attachment; filename="my-gym-data-${dateForGym()}.json"`);
      res.json({
        exportedAt: nowIso(),
        profile: personal.members[0] || null,
        attendance: personal.attendance,
        payments: personal.payments,
        progressLogs: personal.records?.progressLogs || [],
        classBookings: personal.records?.classBookings || [],
        freezeRequests: personal.records?.freezeRequests || [],
        privacyRequests: (stored.state.records?.privacyRequests || []).filter((r) => r.memberId === session.member_id),
        consentManagerLinks: (stored.state.records?.consentManagerLinks || []).filter((c) => c.memberId === session.member_id),
        nominee: personal.members[0]?.nomineeName
          ? {
              name: personal.members[0].nomineeName,
              relation: personal.members[0].nomineeRelation || "",
              phone: personal.members[0].nomineePhone || "",
              email: personal.members[0].nomineeEmail || "",
              updatedAt: personal.members[0].nomineeUpdatedAt || "",
            }
          : null,
        guardianVerification: personal.members[0]?.isMinor
          ? {
              guardianName: personal.members[0].guardianName || "",
              method: personal.members[0].guardianVerificationMethod || "pending_in_person",
              verifiedAt: personal.members[0].guardianVerifiedAt || "",
            }
          : null,
      });
    } catch (err) { next(err); }
  });

  // Member self-service consent withdrawal / opt-in update (DPDP Act Section 6(4))
  app.post("/api/member/consent", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!checkRateLimit(actionAttempts, `consent:${session.user_id}`, 20, 60_000)) {
        return res.status(429).json({ error: "Too many updates. Please wait a moment." });
      }
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can update personal consent." });
      }
      if (typeof req.body?.whatsappOptIn !== "boolean") {
        return res.status(400).json({ error: "Please specify whether WhatsApp consent is enabled." });
      }
      const optIn = req.body.whatsappOptIn;
      const stamp = nowIso();
      let updatedRev = 0;
      let found = false;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const target = nextState.members.find((m) => m.id === session.member_id);
        if (!target) return;
        found = true;
        target.whatsappOptIn = optIn;
        if (optIn) {
          target.consentAccepted = true;
          target.consentAt = stamp;
          target.consentVersion = String(nextState.settings?.privacyNoticeVersion || "2026-12").slice(0, 32);
          target.consentSource = "Member Portal";
          delete target.whatsappOptOutAt;
        } else {
          target.whatsappOptOutAt = stamp;
        }
        nextState.activity = [
          {
            id: randomUUID(),
            type: "consent_update",
            summary: `${target.name} ${optIn ? "granted" : "withdrew"} WhatsApp consent via Member Portal`,
            actor: session.email,
            role: session.role,
            at: stamp,
          },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!found) return res.status(404).json({ error: "Member profile not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "member-consent");
      await audit(session.gym_id, session.user_id, `Member ${optIn ? "granted" : "withdrew"} WhatsApp consent`);
      res.json({ ok: true, whatsappOptIn: optIn });
    } catch (err) { next(err); }
  });

  // Member self-service privacy request: correction, erasure, or grievance (DPDP Sections 12–13)
  app.post("/api/member/privacy-request", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!checkRateLimit(actionAttempts, `privreq:${session.user_id}`, 8, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many privacy requests submitted recently. Please try again later." });
      }
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can submit personal privacy requests." });
      }
      const type = ["erasure", "correction", "grievance"].includes(req.body?.type) ? req.body.type : "";
      const details = String(req.body?.details || "").trim().slice(0, 1000);
      if (!type) return res.status(400).json({ error: "Please select a request type." });
      if (details.length < 5) return res.status(400).json({ error: "Please briefly describe your request." });

      const stamp = nowIso();
      let created = null;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const member = nextState.members.find((m) => m.id === session.member_id)
          || nextState.archivedMembers.find((m) => m.id === session.member_id);
        if (!member) return;
        nextState.records = nextState.records || {};
        const list = Array.isArray(nextState.records.privacyRequests) ? nextState.records.privacyRequests : [];
        created = {
          id: `pr_${randomUUID().slice(0, 12)}`,
          memberId: member.id,
          memberName: member.name,
          memberPhone: member.phone || "",
          type,
          details,
          status: "pending",
          createdAt: stamp,
        };
        nextState.records.privacyRequests = [created, ...list].slice(0, 500);
        nextState.activity = [
          {
            id: randomUUID(),
            type: "privacy_request",
            summary: `${member.name} submitted a DPDP ${type} request`,
            actor: session.email,
            role: session.role,
            at: stamp,
          },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!created) return res.status(404).json({ error: "Member profile not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "privacy-request");
      await audit(session.gym_id, session.user_id, `Submitted DPDP ${type} request (${created.id})`);
      res.status(201).json({ ok: true, request: created });
    } catch (err) { next(err); }
  });

  function anonymizeMemberRecord(m, stamp) {
    const label = `Deleted Member (${String(m.id || "").slice(-6)})`;
    return {
      ...m,
      name: label,
      phone: "",
      email: "",
      dob: "",
      address: "",
      emergencyContact: "",
      photo: "",
      notes: "",
      guardianName: "",
      guardianPhone: "",
      guardianEmail: "",
      nomineeName: "",
      nomineeRelation: "",
      nomineePhone: "",
      nomineeEmail: "",
      whatsappOptIn: false,
      whatsappOptOutAt: stamp,
      anonymizedAt: stamp,
      archivedAt: m.archivedAt || stamp,
    };
  }

  // Admin / Manager resolve DPDP privacy request (optional anonymization on erasure)
  app.post("/api/privacy-requests/:id/resolve", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Only owners and managers can resolve privacy requests." });
      }
      const reqId = String(req.params.id || "").trim();
      const action = req.body?.action === "reject" ? "reject" : "complete";
      const adminNote = String(req.body?.adminNote || "").trim().slice(0, 500);
      const anonymize = Boolean(req.body?.anonymize);
      const stamp = nowIso();

      let updatedReq = null;
      let anonymized = false;
      let updatedRev = 0;

      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        nextState.records = nextState.records || {};
        const list = Array.isArray(nextState.records.privacyRequests) ? nextState.records.privacyRequests : [];
        const targetReq = list.find((r) => r.id === reqId);
        if (!targetReq) return;

        targetReq.status = action === "reject" ? "rejected" : "completed";
        targetReq.adminNote = adminNote;
        targetReq.resolvedAt = stamp;
        targetReq.resolvedBy = session.email;
        updatedReq = targetReq;

        if (action === "complete" && targetReq.type === "erasure" && anonymize && targetReq.memberId) {
          const activeIdx = nextState.members.findIndex((m) => m.id === targetReq.memberId);
          if (activeIdx >= 0) {
            const cleaned = anonymizeMemberRecord(nextState.members[activeIdx], stamp);
            nextState.members.splice(activeIdx, 1);
            nextState.archivedMembers = [cleaned, ...(nextState.archivedMembers || [])];
            anonymized = true;
          } else {
            const archIdx = (nextState.archivedMembers || []).findIndex((m) => m.id === targetReq.memberId);
            if (archIdx >= 0) {
              nextState.archivedMembers[archIdx] = anonymizeMemberRecord(nextState.archivedMembers[archIdx], stamp);
              anonymized = true;
            }
          }
          // Strip member display names from linked attendance entries while keeping visit count intact
          if (anonymized) {
            const label = `Deleted Member (${String(targetReq.memberId).slice(-6)})`;
            nextState.attendance = nextState.attendance.map((a) =>
              a.memberId === targetReq.memberId ? { ...a, memberName: label } : a,
            );
            const linkedUsers = await database
              .prepare("SELECT id FROM users WHERE gym_id=? AND member_id=? AND role='member'")
              .all(session.gym_id, targetReq.memberId);
            await database
              .prepare("UPDATE users SET active=0 WHERE gym_id=? AND member_id=? AND role='member'")
              .run(session.gym_id, targetReq.memberId);
            for (const u of linkedUsers || []) {
              await database.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
            }
          }
        }

        nextState.activity = [
          {
            id: randomUUID(),
            type: "privacy_resolved",
            summary: `Marked DPDP ${targetReq.type} request ${targetReq.status}${anonymized ? " (member PII anonymized)" : ""}`,
            actor: session.email,
            role: session.role,
            at: stamp,
          },
          ...(nextState.activity || []).slice(0, 499),
        ];

        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });

      if (!updatedReq) return res.status(404).json({ error: "Privacy request not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "privacy-resolved");
      await audit(session.gym_id, session.user_id, `Resolved DPDP request ${reqId}: ${updatedReq.status}${anonymized ? " (anonymized)" : ""}`);
      res.json({ ok: true, request: updatedReq, anonymized });
    } catch (err) { next(err); }
  });

  // DPDP Rule 10: Verifiable Parental Consent — Send hashed OTP to guardian email
  app.post("/api/public/guardian/send-otp", async (req, res, next) => {
    try {
      const ipKey = `guardian_otp:${req.ip || "unknown"}`;
      if (!checkRateLimit(contactAttempts, ipKey, 5, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many OTP requests. Please wait 15 minutes." });
      }
      const minorName = String(req.body?.minorName || "").trim().slice(0, 80);
      const guardianEmail = String(req.body?.guardianEmail || "").trim().toLowerCase().slice(0, 254);
      const guardianPhone = String(req.body?.guardianPhone || "").trim().slice(0, 24);
      if (minorName.length < 2) return res.status(400).json({ error: "Please enter the minor's name first." });
      if (!guardianEmail || !safeEmail(guardianEmail)) {
        return res.status(400).json({ error: "Please enter a valid parent/guardian email address for OTP verification." });
      }
      const gym = await database.prepare("SELECT id,name FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!gym) return res.status(503).json({ error: "Gym setup is not complete yet." });

      if (!isEmailConfigured()) {
        return res.json({
          sent: false,
          configured: false,
          channel: "none",
          message: "Email OTP service is not configured yet. Please complete in-person guardian ID verification at reception.",
        });
      }

      const emailRateKey = `guardian_otp_email:${guardianEmail}`;
      if (!checkRateLimit(contactAttempts, emailRateKey, 3, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many verification codes sent to this email. Please wait 15 minutes." });
      }
      const otp = String(randomInt(100000, 1000000));
      const verifId = `gv_${randomUUID().slice(0, 12)}`;
      const expiresAt = Date.now() + 10 * 60_000;
      await database.prepare("DELETE FROM guardian_verifications WHERE expires_at<?").run(Date.now() - 60 * 60_000);
      await database
        .prepare("INSERT INTO guardian_verifications(id,gym_id,minor_name,guardian_email,guardian_phone,otp_hash,attempts,expires_at,created_at) VALUES(?,?,?,?,?,?,0,?,?)")
        .run(verifId, gym.id, minorName, guardianEmail, guardianPhone, tokenHash(`${verifId}:${otp}`), expiresAt, nowIso());

      const mailRes = await sendDpdpNoticeEmail({
        to: guardianEmail,
        gymName: gym.name,
        subject: `${gym.name} — Parent/Guardian Verification Code`,
        heading: "Verifiable Parental Consent Code",
        bodyLines: [
          `A membership request was started for ${minorName} (under 18).`,
          `Your 6-digit verification code is: ${otp}`,
          "This code expires in 10 minutes. Only share it if you are the parent or lawful guardian consenting to gym membership processing.",
        ],
      });
      if (!mailRes.sent) {
        return res.status(502).json({ error: mailRes.error || "Could not send verification email." });
      }
      res.json({ sent: true, configured: true, channel: "email", verificationId: verifId, expiresInSeconds: 600 });
    } catch (err) { next(err); }
  });

  // DPDP Rule 10: Verify guardian OTP and return single-use verificationToken
  app.post("/api/public/guardian/verify-otp", async (req, res, next) => {
    try {
      const ipKey = `guardian_verify:${req.ip || "unknown"}`;
      if (!checkRateLimit(contactAttempts, ipKey, 12, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many verification attempts. Please try again later." });
      }
      const verificationId = String(req.body?.verificationId || "").trim();
      const otp = String(req.body?.otp || "").trim();
      if (!verificationId || !/^\d{6}$/.test(otp)) {
        return res.status(400).json({ error: "Please enter the 6-digit verification code." });
      }
      const row = await database.prepare("SELECT * FROM guardian_verifications WHERE id=?").get(verificationId);
      if (!row || row.consumed_at || row.verified_at || Number(row.expires_at) < Date.now()) {
        return res.status(400).json({ error: "Verification code expired or invalid. Request a new code." });
      }
      if (Number(row.attempts) >= 5) {
        return res.status(429).json({ error: "Too many incorrect attempts. Request a new code." });
      }
      const expected = Buffer.from(row.otp_hash, "utf8");
      const actual = Buffer.from(tokenHash(`${verificationId}:${otp}`), "utf8");
      const ok = expected.length === actual.length && timingSafeEqual(expected, actual);
      if (!ok) {
        await database
          .prepare("UPDATE guardian_verifications SET attempts=attempts+1 WHERE id=? AND attempts<5 AND consumed_at IS NULL")
          .run(verificationId);
        return res.status(400).json({ error: "Incorrect verification code." });
      }
      const token = randomBytes(24).toString("base64url");
      const verifiedAt = nowIso();
      const marked = await database
        .prepare("UPDATE guardian_verifications SET verified_at=?, verification_token_hash=? WHERE id=? AND verified_at IS NULL AND consumed_at IS NULL")
        .run(verifiedAt, tokenHash(token), verificationId);
      if (Number(marked?.changes) !== 1) {
        return res.status(400).json({ error: "Verification code has already been used. Request a new code." });
      }
      res.json({ ok: true, verified: true, verificationToken: token, verifiedAt });
    } catch (err) { next(err); }
  });

  // DPDP Rule 10: Admin/Manager marks in-person ID verification for a minor member
  app.post("/api/members/:id/verify-guardian", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Only owners and managers can verify guardian ID." });
      }
      const memberId = String(req.params.id || "").trim();
      const stamp = nowIso();
      let found = false;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const target = nextState.members.find((m) => m.id === memberId);
        if (!target || !target.isMinor) return;
        found = true;
        target.guardianConsentConfirmed = true;
        target.guardianConsentAt = target.guardianConsentAt || stamp;
        target.guardianVerificationMethod = "in_person_id";
        target.guardianVerifiedAt = stamp;
        target.guardianVerifiedBy = session.email;
        nextState.activity = [
          { id: randomUUID(), type: "guardian_verified", summary: `Verified guardian ID in person for minor member ${target.name}`, actor: session.email, role: session.role, at: stamp },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!found) return res.status(404).json({ error: "Minor member record not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "guardian-verified");
      await audit(session.gym_id, session.user_id, `Verified guardian ID in person for member ${memberId}`);
      res.json({ ok: true, method: "in_person_id", verifiedAt: stamp });
    } catch (err) { next(err); }
  });

  // DPDP Section 14: Member Right to Nominate
  app.post("/api/member/nominee", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!checkRateLimit(actionAttempts, `nominee:${session.user_id}`, 12, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many updates. Please wait a moment." });
      }
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can update their nominee." });
      }
      const nomineeName = String(req.body?.nomineeName || "").trim().slice(0, 80);
      const nomineeRelation = String(req.body?.nomineeRelation || "").trim().slice(0, 40);
      const nomineePhone = String(req.body?.nomineePhone || "").trim().slice(0, 24);
      const nomineeEmail = String(req.body?.nomineeEmail || "").trim().toLowerCase().slice(0, 254);
      if (nomineeEmail && !safeEmail(nomineeEmail)) {
        return res.status(400).json({ error: "Please enter a valid nominee email address or leave it blank." });
      }
      const stamp = nowIso();
      let found = false;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const target = nextState.members.find((m) => m.id === session.member_id);
        if (!target) return;
        found = true;
        target.nomineeName = nomineeName;
        target.nomineeRelation = nomineeName ? nomineeRelation : "";
        target.nomineePhone = nomineeName ? nomineePhone : "";
        target.nomineeEmail = nomineeName ? nomineeEmail : "";
        target.nomineeUpdatedAt = stamp;
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!found) return res.status(404).json({ error: "Member profile not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "member-nominee");
      await audit(session.gym_id, session.user_id, nomineeName ? "Updated DPDP nominee designation" : "Cleared DPDP nominee designation");
      res.json({ ok: true, nomineeUpdatedAt: stamp });
    } catch (err) { next(err); }
  });

  // DPDP Section 6(7): Member Consent Manager reference registry
  app.post("/api/member/consent-managers", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!checkRateLimit(actionAttempts, `cm:${session.user_id}`, 10, 15 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many Consent Manager updates. Please wait." });
      }
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can register a Consent Manager." });
      }
      const providerName = String(req.body?.providerName || "").trim().slice(0, 80);
      const referenceId = String(req.body?.referenceId || "").trim().slice(0, 120);
      const scope = String(req.body?.scope || "Gym membership consent management").trim().slice(0, 160);
      if (providerName.length < 2 || referenceId.length < 3) {
        return res.status(400).json({ error: "Please enter the Consent Manager provider name and your reference ID." });
      }
      const stamp = nowIso();
      const created = {
        id: `cm_${randomUUID().slice(0, 12)}`,
        memberId: session.member_id,
        providerName,
        referenceId,
        scope,
        status: "active",
        recordedAt: stamp,
      };
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        nextState.records = nextState.records || {};
        const list = Array.isArray(nextState.records.consentManagerLinks) ? nextState.records.consentManagerLinks : [];
        nextState.records.consentManagerLinks = [created, ...list].slice(0, 500);
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "consent-manager");
      await audit(session.gym_id, session.user_id, `Registered Consent Manager link (${providerName})`);
      res.status(201).json({ ok: true, link: created });
    } catch (err) { next(err); }
  });

  app.post("/api/member/consent-managers/:id/withdraw", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "member" || !session.member_id) {
        return res.status(403).json({ error: "Only linked member accounts can revoke their Consent Manager link." });
      }
      const linkId = String(req.params.id || "").trim();
      const stamp = nowIso();
      let found = false;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const list = Array.isArray(nextState.records?.consentManagerLinks) ? nextState.records.consentManagerLinks : [];
        const target = list.find((c) => c.id === linkId && c.memberId === session.member_id);
        if (!target) return;
        found = true;
        target.status = "withdrawn";
        target.withdrawnAt = stamp;
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!found) return res.status(404).json({ error: "Consent Manager link not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "consent-manager");
      await audit(session.gym_id, session.user_id, `Withdrew Consent Manager link (${linkId})`);
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  // DPDP Rule 8(2): Retention status, 48-hour pre-erasure notice, and eligible anonymization sweep
  app.get("/api/privacy/retention-report", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Restricted to owners and managers." });
      }
      const stored = await getStoredState(session.gym_id);
      const retentionMonths = Math.max(6, Math.min(120, Math.round(Number(stored.state.settings?.dataRetentionMonths || 24))));
      const noticeHours = Math.max(48, Math.min(720, Math.round(Number(stored.state.settings?.preErasureNoticeHours || 48))));
      const now = Date.now();
      const cutoff = now - retentionMonths * 30.4375 * 86400_000;
      const noticeMs = noticeHours * 3600_000;

      const overdue = (stored.state.archivedMembers || []).filter(
        (m) => !m.anonymizedAt && m.archivedAt && Date.parse(m.archivedAt) < cutoff,
      );
      const pendingNotice = overdue.filter((m) => !m.preErasureNoticeSentAt);
      const warned = overdue.filter((m) => m.preErasureNoticeSentAt && now - Date.parse(m.preErasureNoticeSentAt) < noticeMs);
      const eligibleToPurge = overdue.filter((m) => m.preErasureNoticeSentAt && now - Date.parse(m.preErasureNoticeSentAt) >= noticeMs);

      res.json({
        retentionMonths,
        preErasureNoticeHours: noticeHours,
        smtpConfigured: isEmailConfigured(),
        overdueCount: overdue.length,
        pendingNoticeCount: pendingNotice.length,
        warnedCount: warned.length,
        eligibleToPurgeCount: eligibleToPurge.length,
        overdueSample: overdue.slice(0, 25).map((m) => ({
          id: m.id,
          name: m.name,
          archivedAt: m.archivedAt,
          preErasureNoticeSentAt: m.preErasureNoticeSentAt || "",
          hasEmail: Boolean(m.email),
          hasPhone: Boolean(m.phone),
        })),
      });
    } catch (err) { next(err); }
  });

  app.post("/api/privacy/retention-notify", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Restricted to owners and managers." });
      }
      const stamp = nowIso();
      const stored = await getStoredState(session.gym_id);
      const retentionMonths = Math.max(6, Math.min(120, Math.round(Number(stored.state.settings?.dataRetentionMonths || 24))));
      const noticeHours = Math.max(48, Math.min(720, Math.round(Number(stored.state.settings?.preErasureNoticeHours || 48))));
      const cutoff = Date.now() - retentionMonths * 30.4375 * 86400_000;
      const targets = (stored.state.archivedMembers || []).filter(
        (m) => !m.anonymizedAt && !m.preErasureNoticeSentAt && m.archivedAt && Date.parse(m.archivedAt) < cutoff,
      );
      if (targets.length === 0) {
        return res.json({ ok: true, markedCount: 0, emailsSent: 0, smtpConfigured: isEmailConfigured() });
      }

      const gymName = stored.state.settings?.name || session.gym_name || "Black Demon Fitness";
      let emailsSent = 0;
      const smtpReady = isEmailConfigured();
      if (smtpReady) {
        for (const m of targets) {
          if (m.email && safeEmail(m.email)) {
            const r = await sendDpdpNoticeEmail({
              to: m.email,
              gymName,
              subject: `${gymName} — ${noticeHours}-Hour Data Erasure Notice`,
              heading: "Advance Notice Before Personal Data Erasure",
              bodyLines: [
                `Hello ${m.name},`,
                `Your archived membership record at ${gymName} has reached our ${retentionMonths}-month data retention period.`,
                `Unless you contact our Grievance Officer within the next ${noticeHours} hours, your personal identifiers will be permanently anonymized (accounting totals remain strictly as required by law).`,
              ],
            });
            if (r.sent) emailsSent += 1;
          }
        }
      }

      const targetIds = new Set(targets.map((m) => m.id));
      let updatedRev = 0;
      await database.transaction(async () => {
        const fresh = await getStoredState(session.gym_id);
        const nextState = structuredClone(fresh.state);
        nextState.archivedMembers = (nextState.archivedMembers || []).map((m) =>
          targetIds.has(m.id) ? { ...m, preErasureNoticeSentAt: stamp } : m,
        );
        nextState.activity = [
          { id: randomUUID(), type: "retention_notice", summary: `Issued ${noticeHours}h pre-erasure notice to ${targets.length} archived profile(s) (${emailsSent} email(s) sent)`, actor: session.email, role: session.role, at: stamp },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = fresh.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, fresh.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "retention-notice");
      await audit(session.gym_id, session.user_id, `Issued ${noticeHours}h pre-erasure notice for ${targets.length} archived profile(s)`);
      res.json({ ok: true, markedCount: targets.length, emailsSent, smtpConfigured: smtpReady, noticeHours });
    } catch (err) { next(err); }
  });

  app.post("/api/privacy/retention-purge", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") {
        return res.status(403).json({ error: "Only administrators can run data retention anonymization." });
      }
      const stamp = nowIso();
      let purgedCount = 0;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const retentionMonths = Math.max(6, Math.min(120, Math.round(Number(nextState.settings?.dataRetentionMonths || 24))));
        const noticeHours = Math.max(48, Math.min(720, Math.round(Number(nextState.settings?.preErasureNoticeHours || 48))));
        const now = Date.now();
        const cutoff = now - retentionMonths * 30.4375 * 86400_000;
        const noticeMs = noticeHours * 3600_000;
        const purgedIds = new Set();

        nextState.archivedMembers = (nextState.archivedMembers || []).map((m) => {
          const isOverdue = !m.anonymizedAt && m.archivedAt && Date.parse(m.archivedAt) < cutoff;
          const noticeComplete = Boolean(m.preErasureNoticeSentAt) && now - Date.parse(m.preErasureNoticeSentAt) >= noticeMs;
          if (isOverdue && noticeComplete) {
            purgedIds.add(m.id);
            return anonymizeMemberRecord(m, stamp);
          }
          return m;
        });
        purgedCount = purgedIds.size;
        if (purgedCount > 0) {
          nextState.attendance = nextState.attendance.map((a) =>
            purgedIds.has(a.memberId) ? { ...a, memberName: `Deleted Member (${String(a.memberId).slice(-6)})` } : a,
          );
          for (const mid of purgedIds) {
            const linked = await database
              .prepare("SELECT id FROM users WHERE gym_id=? AND member_id=? AND role='member'")
              .all(session.gym_id, mid);
            await database.prepare("UPDATE users SET active=0 WHERE gym_id=? AND member_id=? AND role='member'").run(session.gym_id, mid);
            for (const u of linked || []) await database.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
          }
          nextState.activity = [
            { id: randomUUID(), type: "retention_purge", summary: `Anonymized ${purgedCount} overdue archived profile(s) after ${noticeHours}h notice`, actor: session.email, role: session.role, at: stamp },
            ...(nextState.activity || []).slice(0, 499),
          ];
          const rev = stored.revision + 1;
          await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
            .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
          updatedRev = rev;
        }
      });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "retention-purge");
      await audit(session.gym_id, session.user_id, `Retention sweep anonymized ${purgedCount} archived profile(s)`);
      res.json({ ok: true, purgedCount });
    } catch (err) { next(err); }
  });

  // DPDP Rule 7: Personal Data Breach Incident Log & 72-Hour DPBI Workflow
  app.get("/api/privacy/breaches", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Restricted to owners and managers." });
      }
      const stored = await getStoredState(session.gym_id);
      const list = Array.isArray(stored.state.records?.breachIncidents) ? stored.state.records.breachIncidents : [];
      res.json({ breaches: list, smtpConfigured: isEmailConfigured() });
    } catch (err) { next(err); }
  });

  app.post("/api/privacy/breaches", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Restricted to owners and managers." });
      }
      const title = String(req.body?.title || "").trim().slice(0, 120);
      const severity = ["low", "medium", "high", "critical"].includes(req.body?.severity) ? req.body.severity : "medium";
      const dataCategories = String(req.body?.dataCategories || "").trim().slice(0, 240);
      const description = String(req.body?.description || "").trim().slice(0, 1200);
      const mitigationSteps = String(req.body?.mitigationSteps || "").trim().slice(0, 1200);
      const discoveredRaw = req.body?.discoveredAt && !Number.isNaN(Date.parse(String(req.body.discoveredAt)))
        ? new Date(String(req.body.discoveredAt)).toISOString()
        : nowIso();
      const deadline72hAt = new Date(Date.parse(discoveredRaw) + 72 * 3600_000).toISOString();
      const affectedMemberIds = Array.isArray(req.body?.affectedMemberIds)
        ? req.body.affectedMemberIds.filter((id) => typeof id === "string").slice(0, 5000)
        : [];
      const affectedCount = Math.max(0, Math.round(Number(req.body?.affectedCount ?? affectedMemberIds.length) || 0));

      if (title.length < 3 || description.length < 5) {
        return res.status(400).json({ error: "Please enter a brief incident title and description." });
      }
      const stamp = nowIso();
      const incident = {
        id: `br_${randomUUID().slice(0, 12)}`,
        title,
        severity,
        discoveredAt: discoveredRaw,
        deadline72hAt,
        affectedCount,
        affectedMemberIds,
        dataCategories: dataCategories || "Contact / membership records",
        description,
        mitigationSteps: mitigationSteps || "Under active investigation.",
        status: "investigating",
        createdBy: session.email,
        createdAt: stamp,
        updatedAt: stamp,
      };
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        nextState.records = nextState.records || {};
        const list = Array.isArray(nextState.records.breachIncidents) ? nextState.records.breachIncidents : [];
        nextState.records.breachIncidents = [incident, ...list].slice(0, 200);
        nextState.activity = [
          { id: randomUUID(), type: "breach_logged", summary: `Logged DPDP breach incident: ${title} (${severity})`, actor: session.email, role: session.role, at: stamp },
          ...(nextState.activity || []).slice(0, 499),
        ];
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "breach-logged");
      await audit(session.gym_id, session.user_id, `Logged DPDP breach incident ${incident.id} (${severity})`);
      res.status(201).json({ ok: true, breach: incident });
    } catch (err) { next(err); }
  });

  app.post("/api/privacy/breaches/:id/update", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (!["admin", "manager"].includes(session.role)) {
        return res.status(403).json({ error: "Restricted to owners and managers." });
      }
      const breachId = String(req.params.id || "").trim();
      const stamp = nowIso();
      let updated = null;
      let updatedRev = 0;
      await database.transaction(async () => {
        const stored = await getStoredState(session.gym_id);
        const nextState = structuredClone(stored.state);
        const list = Array.isArray(nextState.records?.breachIncidents) ? nextState.records.breachIncidents : [];
        const target = list.find((b) => b.id === breachId);
        if (!target) return;
        if (["investigating", "notifying", "reported", "resolved"].includes(req.body?.status)) {
          target.status = req.body.status;
        }
        if (typeof req.body?.dpbiReference === "string") {
          target.dpbiReference = req.body.dpbiReference.trim().slice(0, 120);
          if (target.dpbiReference && !target.dpbiReportedAt) target.dpbiReportedAt = stamp;
        }
        if (typeof req.body?.mitigationSteps === "string" && req.body.mitigationSteps.trim()) {
          target.mitigationSteps = req.body.mitigationSteps.trim().slice(0, 1200);
        }
        target.updatedAt = stamp;
        updated = target;
        const rev = stored.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, stored.revision);
        updatedRev = rev;
      });
      if (!updated) return res.status(404).json({ error: "Breach incident not found." });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "breach-updated");
      await audit(session.gym_id, session.user_id, `Updated breach incident ${breachId}: ${updated.status}`);
      res.json({ ok: true, breach: updated });
    } catch (err) { next(err); }
  });

  app.post("/api/privacy/breaches/:id/notify", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") {
        return res.status(403).json({ error: "Only administrators can dispatch breach notifications." });
      }
      const breachId = String(req.params.id || "").trim();
      const stored = await getStoredState(session.gym_id);
      const list = Array.isArray(stored.state.records?.breachIncidents) ? stored.state.records.breachIncidents : [];
      const incident = list.find((b) => b.id === breachId);
      if (!incident) return res.status(404).json({ error: "Breach incident not found." });

      const gymName = stored.state.settings?.name || session.gym_name || "Black Demon Fitness";
      const targetMembers = Array.isArray(incident.affectedMemberIds) && incident.affectedMemberIds.length > 0
        ? stored.state.members.filter((m) => incident.affectedMemberIds.includes(m.id))
        : stored.state.members;
      const smtpReady = isEmailConfigured();
      let emailsSent = 0;
      if (smtpReady) {
        for (const m of targetMembers) {
          if (m.email && safeEmail(m.email)) {
            const r = await sendDpdpNoticeEmail({
              to: m.email,
              gymName,
              subject: `Important Security & Data Notice — ${gymName}`,
              heading: "Personal Data Breach Notification (DPDP Rule 7)",
              bodyLines: [
                `Hello ${m.name},`,
                `We are writing to notify you of a security incident discovered on ${incident.discoveredAt.slice(0, 10)}: ${incident.title}.`,
                `Data potentially involved: ${incident.dataCategories}.`,
                `Steps taken: ${incident.mitigationSteps}`,
                `If you have questions or need support, contact our Grievance Officer: ${stored.state.settings?.privacyContactName || gymName}${stored.state.settings?.privacyContactEmail ? ` (${stored.state.settings.privacyContactEmail})` : ""}.`,
              ],
            });
            if (r.sent) emailsSent += 1;
          }
        }
      }

      const stamp = nowIso();
      let updatedRev = 0;
      await database.transaction(async () => {
        const fresh = await getStoredState(session.gym_id);
        const nextState = structuredClone(fresh.state);
        const item = (nextState.records?.breachIncidents || []).find((b) => b.id === breachId);
        if (item) {
          item.membersNotifiedAt = stamp;
          item.notifiedCount = emailsSent;
          item.status = item.dpbiReference ? "reported" : "notifying";
          item.updatedAt = stamp;
        }
        const rev = fresh.revision + 1;
        await database.prepare("UPDATE app_state SET revision=?,payload=?,updated_at=? WHERE gym_id=? AND revision=?")
          .run(rev, JSON.stringify(validateState(nextState)), stamp, session.gym_id, fresh.revision);
        updatedRev = rev;
      });
      if (updatedRev) broadcastState(session.gym_id, updatedRev, "breach-notified");
      await audit(session.gym_id, session.user_id, `Dispatched DPDP breach notices for ${breachId} (${emailsSent} emails sent)`);

      const dpbiPacket = {
        format: "DPDP_RULE_7_BREACH_REPORT_V1",
        generatedAt: stamp,
        dataFiduciary: {
          name: gymName,
          grievanceOfficer: stored.state.settings?.privacyContactName || stored.state.settings?.owner || "",
          grievanceEmail: stored.state.settings?.privacyContactEmail || "",
          grievancePhone: stored.state.settings?.privacyContactPhone || stored.state.settings?.phone || "",
        },
        incident: {
          id: incident.id,
          title: incident.title,
          severity: incident.severity,
          discoveredAt: incident.discoveredAt,
          deadline72hAt: incident.deadline72hAt,
          affectedCount: incident.affectedCount || targetMembers.length,
          dataCategories: incident.dataCategories,
          description: incident.description,
          mitigationSteps: incident.mitigationSteps,
        },
        notifications: {
          membersTargeted: targetMembers.length,
          emailsSent,
          smtpConfigured: smtpReady,
          notifiedAt: stamp,
        },
      };
      res.json({ ok: true, emailsSent, membersTargeted: targetMembers.length, smtpConfigured: smtpReady, dpbiPacket });
    } catch (err) { next(err); }
  });

  // DPDP 1-Year Minimum Security / Audit Log Retention Controls
  app.get("/api/audit/retention-status", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin" && !hasTabAccess(session, "audit")) {
        return res.status(403).json({ error: "Audit retention status is restricted to owners and managers." });
      }
      const stats = await database
        .prepare("SELECT COUNT(*) AS total, MIN(created_at) AS oldest, MAX(created_at) AS newest FROM audit_events WHERE gym_id=?")
        .get(session.gym_id);
      const cutoffIso = new Date(Date.now() - 365 * 86400_000).toISOString();
      const older = await database
        .prepare("SELECT COUNT(*) AS count FROM audit_events WHERE gym_id=? AND created_at < ?")
        .get(session.gym_id, cutoffIso);
      res.json({
        minimumRetentionDays: 365,
        immutableLock: true,
        totalEvents: Number(stats?.total || 0),
        oldestEventAt: stats?.oldest || null,
        newestEventAt: stats?.newest || null,
        olderThan365DaysCount: Number(older?.count || 0),
      });
    } catch (err) { next(err); }
  });

  app.get("/api/audit/export", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") {
        return res.status(403).json({ error: "Only administrators can export the full audit archive." });
      }
      const events = await database.prepare(`
        SELECT a.id,a.action,a.created_at,u.name AS user_name,u.email AS user_email
        FROM audit_events a LEFT JOIN users u ON u.id=a.user_id
        WHERE a.gym_id=? ORDER BY a.created_at DESC LIMIT 50000
      `).all(session.gym_id);
      await audit(session.gym_id, session.user_id, `Exported audit log archive (${events.length} entries)`);
      res.setHeader("Content-Disposition", `attachment; filename="audit-log-archive-${dateForGym()}.json"`);
      res.json({ exportedAt: nowIso(), minimumRetentionDays: 365, total: events.length, events });
    } catch (err) { next(err); }
  });

  app.post("/api/audit/purge-expired", async (req, res, next) => {
    try {
      const session = await requireSession(req, res, { csrf: true });
      if (!session) return;
      if (session.role !== "admin") {
        return res.status(403).json({ error: "Only administrators can manage expired audit logs." });
      }
      const days = Math.round(Number(req.body?.olderThanDays || 0));
      if (!Number.isFinite(days) || days < 365) {
        return res.status(400).json({ error: "DPDP security rules require keeping audit logs for at least 365 days." });
      }
      const cutoffIso = new Date(Date.now() - days * 86400_000).toISOString();
      const result = await database.prepare("DELETE FROM audit_events WHERE gym_id=? AND created_at < ?").run(session.gym_id, cutoffIso);
      await audit(session.gym_id, session.user_id, `Purged ${Number(result?.changes || 0)} audit event(s) older than ${days} days`);
      res.json({ ok: true, deletedCount: Number(result?.changes || 0), cutoffIso });
    } catch (err) { next(err); }
  });

  // Contact enquiries viewer (primary gym admin only)
  app.get("/api/contact-enquiries", async (req, res, next) => {
    try {
      const session = await requireSession(req, res);
      if (!session) return;
      if (session.role !== "admin") return res.status(403).json({ error: "Admin only." });
      const primaryGym = await database.prepare("SELECT id FROM gyms ORDER BY created_at LIMIT 1").get();
      if (!primaryGym || primaryGym.id !== session.gym_id) {
        return res.status(403).json({ error: "Contact enquiries are restricted to the primary gym administrator." });
      }
      const rows = await database.prepare("SELECT * FROM contact_enquiries ORDER BY created_at DESC LIMIT 100").all();
      res.json({ enquiries: rows });
    } catch (err) { next(err); }
  });

  // Unknown API route 404
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  // Global error handler
  app.use((err, _req, res, _next) => {
    const status = Number(err.status) || 500;
    if (status >= 500) console.error("Server error:", err.message);
    res.status(status).json({
      error: status >= 500 ? (err.expose === true ? err.message : "The server could not complete this request.") : err.message,
      ...(err.revision ? { revision: err.revision } : {}),
    });
  });

  return { app, database, close: async () => { for (const c of sseClients) c.res.end(); await database.close(); } };
}
