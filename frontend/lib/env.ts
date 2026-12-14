function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : undefined;
}

export function requireEnv(name: string): string {
  const value = readEnv(name);
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function optionalEnv(name: string, fallback?: string): string | undefined {
  return readEnv(name) ?? fallback;
}

export function getNodeEnv(): string {
  return (readEnv("NODE_ENV") || "development").toLowerCase();
}

export function getAuth0Domain(): string {
  return requireEnv("AUTH0_DOMAIN");
}

export function getAuth0ClientId(): string {
  return requireEnv("AUTH0_CLIENT_ID");
}

export function getAuth0ClientSecret(): string {
  return requireEnv("AUTH0_CLIENT_SECRET");
}

export function getAuth0Secret(): string {
  return requireEnv("AUTH0_SECRET");
}

export function getAuth0Audience(): string {
  return requireEnv("AUTH0_AUDIENCE");
}

export function getAppBaseUrl(): string {
  return (
    readEnv("APP_BASE_URL") ||
    readEnv("AUTH0_BASE_URL") ||
    "http://localhost:3000"
  );
}

export function isAuth0CookieSecure(): boolean {
  const explicit = readEnv("AUTH0_COOKIE_SECURE");
  if (explicit === "false") {
    return false;
  }
  if (explicit === "true") {
    return true;
  }
  return getNodeEnv() === "production";
}

/** Playwright invite handoff mock. */
export function isInviteRedeemE2EMock(): boolean {
  return process.env.INVITE_REDEEM_E2E_MOCK === "1";
}

/**
 * Public API base (safe for browser). Not a secret.
 * Must use static `process.env.NEXT_PUBLIC_*` access so Next.js can inline
 * the value into the client bundle (dynamic `process.env[name]` is empty in the browser).
 */
export function getPublicApiBaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return (value && value.length > 0 ? value : "http://localhost:4000").replace(
    /\/+$/,
    "",
  );
}
