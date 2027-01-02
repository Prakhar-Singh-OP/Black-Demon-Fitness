// In-memory auth tokens only (never persisted to localStorage)
let sessionToken = "";
let csrfToken = "";

export function setAuthTokens(tokens: { sessionToken?: string | null; csrfToken?: string | null }) {
  if (typeof tokens.sessionToken === "string") {
    sessionToken = tokens.sessionToken;
  } else if (tokens.sessionToken === null) {
    sessionToken = "";
  }
  if (typeof tokens.csrfToken === "string") {
    csrfToken = tokens.csrfToken;
  } else if (tokens.csrfToken === null) {
    csrfToken = "";
  }
}

export function clearAuthTokens() {
  sessionToken = "";
  csrfToken = "";
}

export function getCsrfToken() {
  return csrfToken;
}

export function getSessionToken() {
  return sessionToken;
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    ...(options.headers || {}),
  };

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (sessionToken) {
    headers["Authorization"] = `Bearer ${sessionToken}`;
  }
  if (csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const res = await fetch(path, {
    method,
    headers,
    credentials: "include",
    signal: options.signal,
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
  });

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (!res.ok) {
    const message =
      (payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : typeof payload === "string" && payload.trim()
          ? payload
          : `Request failed (${res.status})`);
    throw new ApiError(message, res.status, payload);
  }

  return payload as T;
}

export function subscribeEvents(onMessage: (event: { type?: string; version?: number; [key: string]: unknown }) => void): () => void {
  if (typeof EventSource === "undefined") return () => {};
  const url = "/api/events";
  let source: EventSource | null = null;
  try {
    source = new EventSource(url, { withCredentials: true });
    source.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        onMessage(parsed);
      } catch {
        // Ignore keepalive or malformed events
      }
    };
    source.addEventListener("state", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        onMessage({ type: "state", ...parsed });
      } catch {
        // Ignore
      }
    });
    source.addEventListener("whatsapp", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        onMessage({ type: "whatsapp", ...parsed });
      } catch {
        // Ignore
      }
    });
  } catch {
    return () => {};
  }
  return () => {
    source?.close();
  };
}
