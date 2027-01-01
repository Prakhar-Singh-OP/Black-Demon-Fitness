import { createHash, randomBytes } from "node:crypto";

/**
 * Vendor-agnostic biometric attendance hardware adapter registry.
 * IMPORTANT: Physical fingerprint/face attendance machines require vendor-specific
 * protocols, SDKs, or local bridge agents. Only the generic signed webhook ingestion
 * contract is active until a concrete device model and vendor spec are supplied.
 */
export const BIOMETRIC_ADAPTERS = [
  {
    id: "generic-webhook",
    name: "Generic Signed Webhook",
    vendor: "Standard HTTP/JSON",
    capabilities: ["fingerprint", "face", "rfid", "pin"],
    status: "ready",
    description: "Accepts normalized attendance events authenticated with a per-device hashed API key and idempotent event ID.",
  },
  {
    id: "zkteco-push",
    name: "ZKTeco ADMS / Push Protocol",
    vendor: "ZKTeco",
    capabilities: ["fingerprint", "face", "rfid"],
    status: "ready",
    description: "Direct ZKTeco ADMS / Push endpoint (/iclock/cdata). Register your device serial number, then point your terminal's ADMS server address here for real-time fingerprint, face, and RFID check-ins.",
  },
  {
    id: "hikvision-isapi",
    name: "Hikvision ISAPI Event Stream",
    vendor: "Hikvision",
    capabilities: ["face", "fingerprint", "card"],
    status: "awaiting_hardware_spec",
    description: "Adapter interface reserved. Requires MinMoe/terminal model credentials and local network bridge agent.",
  },
  {
    id: "essl-iclock",
    name: "eSSL iClock Push Agent",
    vendor: "eSSL Security",
    capabilities: ["fingerprint", "face"],
    status: "awaiting_hardware_spec",
    description: "Adapter interface reserved. Requires eSSL device serial, firmware spec, and push gateway configuration.",
  },
  {
    id: "suprema-biostar",
    name: "Suprema BioStar 2 Webhook",
    vendor: "Suprema",
    capabilities: ["fingerprint", "face", "mobile_card"],
    status: "awaiting_hardware_spec",
    description: "Adapter interface reserved. Requires BioStar 2 server API endpoint and service credentials.",
  },
];

export function generateDeviceApiKey() {
  const rawKey = `bdf_dev_${randomBytes(24).toString("base64url")}`;
  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  return { rawKey, keyHash };
}

export function hashDeviceApiKey(rawKey) {
  return createHash("sha256").update(String(rawKey || "")).digest("hex");
}

export function normalizeIncomingAttendanceEvent(protocol, payload) {
  if (!payload || typeof payload !== "object") {
    throw Object.assign(new Error("Invalid attendance event payload."), { status: 400 });
  }
  const eventId = String(payload.eventId || payload.event_id || "").trim();
  const externalUserId = String(payload.externalUserId || payload.external_user_id || payload.memberId || "").trim();
  const eventTime = String(payload.eventTime || payload.event_time || new Date().toISOString()).trim();
  const verificationMethod = String(payload.verificationMethod || payload.method || "unknown").toLowerCase();
  const allowedMethods = new Set(["fingerprint", "face", "rfid", "card", "pin", "qr", "unknown"]);

  if (!eventId || eventId.length > 120) {
    throw Object.assign(new Error("eventId is required (max 120 chars) for replay protection."), { status: 400 });
  }
  if (!externalUserId || externalUserId.length > 120) {
    throw Object.assign(new Error("externalUserId or memberId is required."), { status: 400 });
  }
  const parsedTime = Date.parse(eventTime);
  if (Number.isNaN(parsedTime)) {
    throw Object.assign(new Error("eventTime must be a valid ISO timestamp."), { status: 400 });
  }
  const nowMs = Date.now();
  if (Math.abs(nowMs - parsedTime) > 7 * 24 * 60 * 60 * 1000) {
    throw Object.assign(new Error("eventTime is outside the permitted 7-day replay window."), { status: 400 });
  }
  const rawHash = createHash("sha256").update(JSON.stringify({ protocol, eventId, externalUserId, eventTime })).digest("hex");
  return {
    eventId,
    externalUserId,
    eventTime: new Date(parsedTime).toISOString(),
    verificationMethod: allowedMethods.has(verificationMethod) ? verificationMethod : "unknown",
    rawHash,
  };
}

export function isValidDeviceSerial(serialNumber) {
  return /^[A-Za-z0-9._-]{4,64}$/.test(String(serialNumber || "").trim());
}

/**
 * Parses ZKTeco ADMS / iClock ATTLOG tab-separated punch records.
 * Format per line: <PIN>\t<YYYY-MM-DD HH:MM:SS>\t<status>\t<verify>[...]
 */
export function parseZktecoAttLog(rawBody, serialNumber, tzOffset = "+05:30") {
  const sn = String(serialNumber || "").trim();
  if (!isValidDeviceSerial(sn)) return [];
  const safeOffset = /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(String(tzOffset || "")) ? String(tzOffset) : "+05:30";
  const nowMs = Date.now();
  const maxPastMs = 30 * 24 * 60 * 60 * 1000;
  const maxFutureMs = 24 * 60 * 60 * 1000;
  const verifyMap = {
    "0": "unknown",
    "1": "fingerprint",
    "2": "fingerprint",
    "3": "pin",
    "4": "rfid",
    "15": "face",
    "16": "face",
    "25": "fingerprint",
  };
  const lines = String(rawBody || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const events = [];
  for (const line of lines.slice(0, 200)) {
    const parts = line.split("\t");
    if (parts.length < 2) continue;
    const pin = String(parts[0] || "").trim().slice(0, 120);
    const rawTime = String(parts[1] || "").trim();
    const verifyCode = String(parts[3] || "1").trim();
    if (!pin || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(rawTime)) continue;
    const normalizedTime = rawTime.replace(" ", "T");
    const isoInput = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalizedTime)
      ? normalizedTime
      : `${normalizedTime}${safeOffset}`;
    const parsedMs = Date.parse(isoInput);
    if (Number.isNaN(parsedMs)) continue;
    if (parsedMs < nowMs - maxPastMs || parsedMs > nowMs + maxFutureMs) continue;
    const eventTime = new Date(parsedMs).toISOString();
    const eventId = `zk:${sn}:${pin}:${eventTime}`;
    const verificationMethod = verifyMap[verifyCode] || "fingerprint";
    const rawHash = createHash("sha256")
      .update(JSON.stringify({ protocol: "zkteco-push", sn, pin, eventTime }))
      .digest("hex");
    events.push({ eventId, externalUserId: pin, eventTime, verificationMethod, rawHash });
  }
  return events;
}
