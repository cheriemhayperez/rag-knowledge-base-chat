import { getApiBaseUrl } from "@/lib/config";
import { isInviteRedeemE2EMock } from "@/lib/env";

export type RedeemStartSuccess = {
  redeemSessionId: string;
  expiresAt: string;
  invitation: {
    id: string;
    role: string;
    expiresAt: string;
  };
};

export type RedeemStartFailure = {
  status: number;
  error: string;
};

export type RedeemStartResult =
  | { ok: true; data: RedeemStartSuccess }
  | { ok: false; failure: RedeemStartFailure | "network" };


const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;

export function isPlausibleInvitationToken(token: string): boolean {
  return INVITE_TOKEN_RE.test(token.trim());
}

export async function startRedeemSession(
  rawToken: string,
): Promise<RedeemStartResult> {
  const token = rawToken.trim();
  if (!token || !isPlausibleInvitationToken(token)) {
    return {
      ok: false,
      failure: { status: 400, error: "token is required" },
    };
  }

  // Frontend E2E mock — avoids real Express/Neon for Next handoff tests.
  if (isInviteRedeemE2EMock()) {
    return mockRedeemStart(token);
  }

  try {
    const response = await fetch(
      `${getApiBaseUrl()}/api/invitations/redeem/start`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      },
    );

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (response.status === 201) {
      const data = body as Partial<RedeemStartSuccess> | null;
      if (
        typeof data?.redeemSessionId === "string" &&
        data.redeemSessionId.length > 0 &&
        data.invitation &&
        typeof data.invitation.id === "string"
      ) {
        return { ok: true, data: data as RedeemStartSuccess };
      }
      return {
        ok: false,
        failure: { status: 502, error: "Invalid redeem response" },
      };
    }

    const error =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : "Failed to start redemption";

    return {
      ok: false,
      failure: { status: response.status, error },
    };
  } catch {
    return { ok: false, failure: "network" };
  }
}

function mockRedeemStart(token: string): RedeemStartResult {
  if (token.startsWith("expired")) {
    return {
      ok: false,
      failure: { status: 410, error: "Invitation has expired" },
    };
  }
  if (token.startsWith("revoked")) {
    return {
      ok: false,
      failure: { status: 403, error: "Invitation has been revoked" },
    };
  }
  if (token.startsWith("accepted")) {
    return {
      ok: false,
      failure: { status: 409, error: "Invitation already accepted" },
    };
  }
  if (token.startsWith("invalid") || token === "nope") {
    return {
      ok: false,
      failure: { status: 404, error: "Invitation not found" },
    };
  }
  if (token.startsWith("down")) {
    return { ok: false, failure: "network" };
  }
  if (token.startsWith("valid") || token.startsWith("oktoken")) {
    const redeemSessionId = `e2e_session_${token.slice(0, 12)}_${"x".repeat(32)}`;
    return {
      ok: true,
      data: {
        redeemSessionId,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        invitation: {
          id: "00000000-0000-4000-8000-000000000001",
          role: "member",
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
      },
    };
  }
  return {
    ok: false,
    failure: { status: 404, error: "Invitation not found" },
  };
}
