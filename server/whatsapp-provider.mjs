import { createHmac, timingSafeEqual } from "node:crypto";

async function graphRequest(config, path, { method = "GET", body, fetchImpl = fetch } = {}) {
  const version = /^v\d+\.\d+$/.test(config.graphVersion || "") ? config.graphVersion : "v22.0";
  let response;
  try {
    response = await fetchImpl(`https://graph.facebook.com/${version}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      body,
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw Object.assign(new Error("Could not reach Meta WhatsApp Cloud API. Check server internet access and try again."), { status: 502, expose: true });
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw Object.assign(new Error("Meta WhatsApp Cloud API returned an unreadable response."), { status: 502, expose: true });
  }
  if (!response.ok) {
    const code = result?.error?.code;
    const message = typeof result?.error?.message === "string" ? result.error.message.slice(0, 240) : "";
    throw Object.assign(
      new Error(message || `Meta WhatsApp Cloud API rejected the request (${response.status}, code ${code || "unknown"}).`),
      { status: 502, code, expose: true },
    );
  }
  return result;
}

export async function sendMembershipCard(config, { recipient, memberName, plan, imageBytes }, fetchImplementation = fetch) {
  const upload = new FormData();
  upload.set("messaging_product", "whatsapp");
  upload.set("type", "image/png");
  upload.set("file", new Blob([imageBytes], { type: "image/png" }), "membership-card.png");
  const media = await graphRequest(config, `${config.phoneNumberId}/media`, {
    method: "POST",
    body: upload,
    fetchImpl: fetchImplementation,
  });
  if (typeof media.id !== "string" || !media.id) {
    throw Object.assign(new Error("Meta did not return a media ID for the membership card."), { status: 502 });
  }

  const result = await graphRequest(config, `${config.phoneNumberId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "template",
      template: {
        name: config.templateName,
        language: { code: config.templateLanguage },
        components: [
          { type: "header", parameters: [{ type: "image", image: { id: media.id } }] },
          { type: "body", parameters: [{ type: "text", text: memberName }, { type: "text", text: plan }] },
        ],
      },
    }),
    fetchImpl: fetchImplementation,
  });
  const messageId = result?.messages?.[0]?.id;
  if (typeof messageId !== "string" || !messageId) {
    throw Object.assign(new Error("Meta did not confirm the WhatsApp message request."), { status: 502 });
  }
  return messageId;
}

export async function sendTextMessage(config, { recipient, body }, fetchImplementation = fetch) {
  const result = await graphRequest(config, `${config.phoneNumberId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "text",
      text: { preview_url: false, body: String(body).slice(0, 4096) },
    }),
    fetchImpl: fetchImplementation,
  });
  const messageId = result?.messages?.[0]?.id;
  if (typeof messageId !== "string" || !messageId) {
    throw Object.assign(new Error("Meta did not confirm the WhatsApp message request."), { status: 502 });
  }
  return messageId;
}

export async function sendTemplateMessage(config, { recipient, templateName, languageCode, bodyParams = [] }, fetchImplementation = fetch) {
  const components = bodyParams.length
    ? [{ type: "body", parameters: bodyParams.map((text) => ({ type: "text", text: String(text) })) }]
    : [];
  const result = await graphRequest(config, `${config.phoneNumberId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "template",
      template: {
        name: templateName,
        language: { code: languageCode || config.templateLanguage || "en" },
        ...(components.length ? { components } : {}),
      },
    }),
    fetchImpl: fetchImplementation,
  });
  const messageId = result?.messages?.[0]?.id;
  if (typeof messageId !== "string" || !messageId) {
    throw Object.assign(new Error("Meta did not confirm the WhatsApp template message."), { status: 502 });
  }
  return messageId;
}

export async function testWhatsAppConnection(config, fetchImplementation = fetch) {
  const result = await graphRequest(
    config,
    `${config.phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating`,
    { method: "GET", fetchImpl: fetchImplementation },
  );
  return {
    id: result.id,
    displayPhoneNumber: result.display_phone_number || "",
    verifiedName: result.verified_name || "",
    qualityRating: result.quality_rating || "",
  };
}

export async function syncMetaTemplates(config, wabaId, fetchImplementation = fetch) {
  if (!/^\d{5,30}$/.test(String(wabaId || ""))) {
    throw Object.assign(new Error("Configure a valid numeric WhatsApp Business Account ID (WABA ID) to sync templates."), { status: 400 });
  }
  const result = await graphRequest(
    config,
    `${wabaId}/message_templates?fields=id,name,status,category,language,components&limit=100`,
    { method: "GET", fetchImpl: fetchImplementation },
  );
  return Array.isArray(result.data) ? result.data : [];
}

export function verifyWebhookSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || typeof signatureHeader !== "string" || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeWhatsAppPhone(phone, countryCode = "91") {
  const source = String(phone || "").trim();
  const cc = String(countryCode || "91").replace(/\D/g, "");
  let digits = source.replace(/\D/g, "");
  if (source.startsWith("+")) return /^\d{8,15}$/.test(digits) ? digits : "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (cc && digits.startsWith(cc) && digits.length >= cc.length + 8) {
    return /^\d{8,15}$/.test(digits) ? digits : "";
  }
  digits = digits.replace(/^0+/, "");
  const normalized = `${cc}${digits}`;
  return /^\d{8,15}$/.test(normalized) ? normalized : "";
}
