import { readFileSync } from "node:fs";

export type DatabaseIdentity = {
  hostname: string;
  /** Pooler suffix stripped for comparison. */
  normalizedHostname: string;
  endpointId: string;
  database: string;
  port: string;
};

function stripQuotes(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, "");
}

export function parseDatabaseUrl(raw: string): URL {
  const trimmed = stripQuotes(raw);
  try {
    return new URL(trimmed);
  } catch {
    throw new Error(`Invalid database URL: ${trimmed.slice(0, 32)}…`);
  }
}

/** Avoid node-pg's require→verify-full warning. */
export function ensureVerifyFullSslMode(rawUrl: string): string {
  const url = parseDatabaseUrl(rawUrl);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

export function getDatabaseIdentity(rawUrl: string): DatabaseIdentity {
  const url = parseDatabaseUrl(rawUrl);
  const hostname = url.hostname.toLowerCase();
  const normalizedHostname = hostname.replace(/-pooler\./, ".");
  const endpointId = hostname.split(".")[0]?.replace(/-pooler$/, "") ?? "";
  const database = (url.pathname || "/").replace(/^\//, "") || "neondb";
  const port = url.port || "5432";
  return { hostname, normalizedHostname, endpointId, database, port };
}

export function identitiesMatch(
  left: DatabaseIdentity,
  right: DatabaseIdentity,
): boolean {
  return (
    left.normalizedHostname === right.normalizedHostname &&
    left.database === right.database &&
    left.port === right.port
  );
}

export function assertNeonHost(
  identity: DatabaseIdentity,
  label: string,
): void {
  if (!identity.normalizedHostname.endsWith(".neon.tech")) {
    throw new Error(
      `${label} must be a Neon host (*.neon.tech). Got: ${identity.hostname}`,
    );
  }
}

/** Neon + allowlisted endpoint, and not the same identity as production/dev. */
export function assertAllowedTestDatabase(options: {
  testDatabaseUrl: string;
  productionDatabaseUrl?: string;
  endpointAllowlist: string[];
}): DatabaseIdentity {
  const testIdentity = getDatabaseIdentity(options.testDatabaseUrl);
  assertNeonHost(testIdentity, "TEST_DATABASE_URL");

  const allowlist = options.endpointAllowlist
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (allowlist.length === 0) {
    throw new Error(
      "TEST_NEON_ENDPOINT_ALLOWLIST is required (comma-separated Neon endpoint ids for the dedicated test branch).",
    );
  }

  if (!allowlist.includes(testIdentity.endpointId.toLowerCase())) {
    throw new Error(
      [
        "TEST_DATABASE_URL endpoint is not allowlisted for Playwright.",
        `endpoint=${testIdentity.endpointId}`,
        `allowlist=${allowlist.join(",")}`,
        "Create/use the dedicated Neon test branch and set TEST_NEON_ENDPOINT_ALLOWLIST to its endpoint id.",
      ].join(" "),
    );
  }

  const productionUrl = options.productionDatabaseUrl?.trim();
  if (productionUrl) {
    const productionIdentity = getDatabaseIdentity(productionUrl);
    if (identitiesMatch(testIdentity, productionIdentity)) {
      throw new Error(
        "Refusing Playwright tests: TEST_DATABASE_URL matches development/production DATABASE_URL identity. Use a dedicated Neon test branch.",
      );
    }
  }

  return testIdentity;
}

export function readDatabaseUrlFromEnvFile(
  filePath: string,
): string | undefined {
  try {
    const text = readFileSync(filePath, "utf8");
    const match = text.match(/^DATABASE_URL=(.*)$/m);
    if (!match?.[1]) {
      return undefined;
    }
    return stripQuotes(match[1]);
  } catch {
    return undefined;
  }
}
