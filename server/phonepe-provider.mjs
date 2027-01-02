import { timingSafeEqual } from "node:crypto";

const environments = {
  sandbox: {
    api: "https://api-preprod.phonepe.com/apis/pg-sandbox",
    auth: "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
  },
  production: {
    api: "https://api.phonepe.com/apis/pg",
    auth: "https://api.phonepe.com/apis/identity-manager/v1/oauth/token",
  },
};

export function createPhonePeClient({ env = process.env, fetchImpl = fetch, now = Date.now } = {}) {
  const environment = environments[env.PHONEPE_ENV === "production" ? "production" : "sandbox"];
  const apiBase = env.NODE_ENV === "test" && env.PHONEPE_API_BASE_URL
    ? env.PHONEPE_API_BASE_URL.replace(/\/$/, "")
    : environment.api;
  const authUrl = env.NODE_ENV === "test" && env.PHONEPE_AUTH_URL
    ? env.PHONEPE_AUTH_URL
    : environment.auth;
  let tokenCache = null;

  function isConfigured() {
    return Boolean(
      env.PHONEPE_CLIENT_ID?.trim()
      && env.PHONEPE_CLIENT_SECRET?.trim()
      && env.PHONEPE_CLIENT_VERSION?.trim()
      && env.PHONEPE_WEBHOOK_USERNAME?.trim()
      && env.PHONEPE_WEBHOOK_PASSWORD?.trim(),
    );
  }

  function verifyWebhookAuthorization(header) {
    if (!env.PHONEPE_WEBHOOK_USERNAME?.trim() || !env.PHONEPE_WEBHOOK_PASSWORD?.trim() || typeof header !== "string") return false;
    const expected = Buffer.from(`Basic ${Buffer.from(`${env.PHONEPE_WEBHOOK_USERNAME}:${env.PHONEPE_WEBHOOK_PASSWORD}`).toString("base64")}`);
    const actual = Buffer.from(header);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async function responseJson(response) {
    let value;
    try {
      value = await response.json();
    } catch {
      throw new Error("PhonePe returned an unreadable response.");
    }
    if (!response.ok) throw new Error("PhonePe could not complete the payment request. Check the merchant configuration.");
    return value;
  }

  async function accessToken() {
    if (!env.PHONEPE_CLIENT_ID?.trim() || !env.PHONEPE_CLIENT_SECRET?.trim() || !env.PHONEPE_CLIENT_VERSION?.trim()) {
      throw new Error("PhonePe payments are not configured on the gym server.");
    }
    if (tokenCache && tokenCache.expiresAt > now() + 30_000) return tokenCache.value;
    const body = new URLSearchParams({
      client_id: env.PHONEPE_CLIENT_ID.trim(),
      client_version: env.PHONEPE_CLIENT_VERSION.trim(),
      client_secret: env.PHONEPE_CLIENT_SECRET.trim(),
      grant_type: "client_credentials",
    });
    const response = await fetchImpl(authUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const result = await responseJson(response);
    if (typeof result.access_token !== "string" || !result.access_token) {
      throw new Error("PhonePe did not return an access token. Check the merchant configuration.");
    }
    const expires = Number(result.expires_at);
    const expiresAt = Number.isFinite(expires) ? (expires < 1_000_000_000_000 ? expires * 1000 : expires) : now() + 300_000;
    tokenCache = { value: result.access_token, expiresAt: Math.min(expiresAt, now() + 3_300_000) };
    return tokenCache.value;
  }

  async function authenticatedRequest(url, options = {}) {
    const token = await accessToken();
    const response = await fetchImpl(url, {
      ...options,
      headers: { Accept: "application/json", Authorization: `O-Bearer ${token}`, ...options.headers },
      signal: AbortSignal.timeout(15_000),
    });
    return responseJson(response);
  }

  async function createCheckout({ merchantOrderId, amount, redirectUrl }) {
    const result = await authenticatedRequest(`${apiBase}/checkout/v2/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantOrderId,
        amount,
        expireAfter: 1800,
        paymentFlow: {
          type: "PAY_PAGE",
          merchantUrls: { redirectUrl },
        },
      }),
    });
    let checkoutUrl;
    try {
      checkoutUrl = new URL(result.redirectUrl);
    } catch {
      throw new Error("PhonePe did not return a secure checkout link.");
    }
    if (checkoutUrl.protocol !== "https:" || !checkoutUrl.hostname.endsWith(".phonepe.com")) {
      throw new Error("PhonePe did not return a secure checkout link.");
    }
    return { redirectUrl: checkoutUrl.toString() };
  }

  async function getOrderStatus(merchantOrderId) {
    return authenticatedRequest(`${apiBase}/checkout/v2/order/${encodeURIComponent(merchantOrderId)}/status?details=true`);
  }

  return { isConfigured, verifyWebhookAuthorization, createCheckout, getOrderStatus };
}

let defaultClient;
function getDefaultClient() {
  defaultClient ||= createPhonePeClient();
  return defaultClient;
}

export const phonePe = {
  isConfigured: (...args) => getDefaultClient().isConfigured(...args),
  verifyWebhookAuthorization: (...args) => getDefaultClient().verifyWebhookAuthorization(...args),
  createCheckout: (...args) => getDefaultClient().createCheckout(...args),
  getOrderStatus: (...args) => getDefaultClient().getOrderStatus(...args),
};
