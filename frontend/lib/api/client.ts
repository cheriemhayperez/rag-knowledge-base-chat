import { clearApiAccessTokenCache } from "@/lib/api/access-token-cache";
import { ApiError, readErrorMessage } from "@/lib/api/errors";

export type FetchJsonOptions = {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
  errorFallback: string;
  invalidFallback: string;
  auth?: boolean;
};

type AccessTokenProvider = () => Promise<string>;

async function defaultAccessTokenProvider(): Promise<string> {
  const { getApiAccessToken } = await import("@/lib/api/access-token");
  return getApiAccessToken();
}

let accessTokenProvider: AccessTokenProvider = defaultAccessTokenProvider;
export function setAccessTokenProviderForTests(
  provider: AccessTokenProvider | null,
): void {
  accessTokenProvider = provider ?? defaultAccessTokenProvider;
}

type MembershipLossHandler = () => void;
let membershipLossHandler: MembershipLossHandler | null = null;

/** Called when a protected API returns 403 with no usable membership. */
export function setMembershipLossHandler(
  handler: MembershipLossHandler | null,
): void {
  membershipLossHandler = handler;
}

function maybeNotifyMembershipLoss(
  status: number,
  message: string,
  url: string,
): void {
  if (status !== 403 || !membershipLossHandler) return;
  // Skip /api/me — that request is the membership check.
  if (/\/api\/me(?:\?|$)/.test(url)) return;
  if (
    /no business membership|disabled|not provisioned|forbidden/i.test(message)
  ) {
    membershipLossHandler();
  }
}

export function applyBearerAuth(headers: Headers, token: string): void {
  headers.set("Authorization", `Bearer ${token}`);
}

function statusMessage(
  status: number,
  body: unknown,
  fallback: string,
): string {
  const fromBody = readErrorMessage(body, "");
  if (status === 401) {
    return fromBody || "Authentication required. Please sign in again.";
  }
  if (status === 403) {
    return (
      fromBody ||
      "You do not have access to this business. Ask an admin to grant membership."
    );
  }
  return fromBody || fallback;
}

function toHeaderRecord(init?: HeadersInit): Record<string, string> {
  const headers = new Headers(init);
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key] = value;
  });
  return record;
}

export async function fetchJson<T>(
  url: string,
  options: FetchJsonOptions,
  guard: (body: unknown) => body is T,
): Promise<T> {
  const headerRecord = toHeaderRecord(options.headers);
  const requireAuth = options.auth !== false;

  if (requireAuth) {
    const token = await accessTokenProvider();
    const authHeaders = new Headers(headerRecord);
    applyBearerAuth(authHeaders, token);
    const authorization = authHeaders.get("Authorization");
    if (authorization) {
      headerRecord.Authorization = authorization;
    }
  }

  if (typeof FormData !== "undefined" && options.body instanceof FormData) {
    delete headerRecord["Content-Type"];
    delete headerRecord["content-type"];
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method,
      headers: headerRecord,
      body: options.body,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "Unable to reach the API. Check that the backend is running and try again.",
      0,
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearApiAccessTokenCache();
    }
    const message = statusMessage(
      response.status,
      body,
      options.errorFallback,
    );
    maybeNotifyMembershipLoss(response.status, message, url);
    throw new ApiError(message, response.status);
  }

  if (!guard(body)) {
    throw new ApiError(options.invalidFallback, 500);
  }

  return body;
}
