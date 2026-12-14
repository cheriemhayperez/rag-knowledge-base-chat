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

export function isTestEnv(): boolean {
  return getNodeEnv() === "test";
}

export function isProductionEnv(): boolean {
  return getNodeEnv() === "production";
}

export function getPort(): number {
  const raw = readEnv("PORT");
  if (!raw) {
    return 4000;
  }
  const port = Number(raw);
  return Number.isFinite(port) && port > 0 ? port : 4000;
}

/** Gemini / Google Generative Language API key. */
export function getGeminiApiKey(): string {
  return requireEnv("GEMINI_API_KEY");
}

export function getGeminiEmbeddingModel(): string | undefined {
  return readEnv("GEMINI_EMBEDDING_MODEL");
}

export function getGeminiEmbeddingDimensions(): string | undefined {
  return readEnv("GEMINI_EMBEDDING_DIMENSIONS");
}

export function getGeminiChatModel(): string | undefined {
  return readEnv("GEMINI_CHAT_MODEL");
}

/** Resend API key for invitation email. */
export function getResendApiKey(): string {
  return requireEnv("RESEND_API_KEY");
}

export function getResendFromEmail(): string | undefined {
  return readEnv("RESEND_FROM_EMAIL");
}

export function getInviteFromEmail(): string | undefined {
  return readEnv("INVITE_FROM_EMAIL");
}

export function getAuth0Domain(): string {
  return requireEnv("AUTH0_DOMAIN");
}

export function getAuth0Audience(): string {
  return requireEnv("AUTH0_AUDIENCE");
}

export function getAuth0IssuerBaseUrl(): string {
  return requireEnv("AUTH0_ISSUER_BASE_URL");
}

/**
 * Custom claim namespace for invite identity claims.
 * Defaults to AUTH0_AUDIENCE when AUTH0_CLAIM_NAMESPACE is unset.
 */
export function getAuth0ClaimNamespace(): string {
  const explicit = readEnv("AUTH0_CLAIM_NAMESPACE");
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }
  return getAuth0Audience().replace(/\/+$/, "");
}

export function getAppBaseUrl(): string | undefined {
  return readEnv("APP_BASE_URL") || readEnv("INVITE_APP_BASE_URL");
}

/**
 * Shared secret for Auth0 Post-Login Action → backend membership check.
 * Never expose via NEXT_PUBLIC_*. Optional locally; required for the
 * /auth/check-login-access endpoint to authorize Action calls.
 */
export function getAuth0ActionSecret(): string | undefined {
  return readEnv("AUTH0_ACTION_SECRET");
}

/**
 * Comma-separated browser origins allowed by CORS.
 * Empty / unset → Reflect request origin is NOT used; in non-production
 * defaults to APP_BASE_URL or localhost:3000. Production requires CORS_ORIGINS.
 */
export function getCorsOrigins(): string[] | true {
  const raw = readEnv("CORS_ORIGINS");
  if (raw) {
    return raw.split(",").map((part) => part.trim()).filter(Boolean);
  }
  if (isProductionEnv()) {
    throw new Error(
      "CORS_ORIGINS is required in production (comma-separated frontend origins)",
    );
  }
  const appBase = getAppBaseUrl() || "http://localhost:3000";
  return [appBase.replace(/\/+$/, "")];
}


export function assertBackendSecretsPresent(): void {
  if (isTestEnv()) {
    return;
  }
  requireEnv("DATABASE_URL");
  requireEnv("GEMINI_API_KEY");
  requireEnv("AUTH0_DOMAIN");
  requireEnv("AUTH0_AUDIENCE");
  requireEnv("AUTH0_ISSUER_BASE_URL");
  void getAuth0ClaimNamespace();
  if (isProductionEnv()) {
    getCorsOrigins();
  }
}
