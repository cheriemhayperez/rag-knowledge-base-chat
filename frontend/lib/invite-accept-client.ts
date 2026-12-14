import "server-only";

import axios from "axios";
import { createServerApiClient, serverApi } from "@/lib/api/server-axios";
import { isInviteRedeemE2EMock } from "@/lib/env";

export type AcceptInvitationSuccess = {
  invitationId: string;
  businessId: string;
  role: string;
  userId: string;
  idempotent: boolean;
};

export type AcceptInvitationFailure = {
  status: number;
  error: string;
};

export type AcceptInvitationResult =
  | { ok: true; data: AcceptInvitationSuccess }
  | { ok: false; failure: AcceptInvitationFailure | "network" | "unauthorized" };

type AcceptClientOptions = {
  getAccessToken?: () => Promise<string>;
};

export async function acceptInvitationSession(
  options: {
    redeemSessionId: string;
  } & AcceptClientOptions,
): Promise<AcceptInvitationResult> {
  const redeemSessionId = options.redeemSessionId.trim();
  if (!redeemSessionId) {
    return {
      ok: false,
      failure: { status: 400, error: "redeemSessionId is required" },
    };
  }

  if (isInviteRedeemE2EMock()) {
    return mockAccept(redeemSessionId);
  }

  const client = options.getAccessToken
    ? createServerApiClient({ getAccessToken: options.getAccessToken })
    : serverApi;

  try {
    const response = await client.post<AcceptInvitationSuccess>(
      "/api/invitations/accept",
      { redeemSessionId },
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    const data = response.data;
    if (
      typeof data?.invitationId === "string" &&
      typeof data?.businessId === "string" &&
      typeof data?.userId === "string" &&
      typeof data?.role === "string"
    ) {
      return {
        ok: true,
        data: {
          invitationId: data.invitationId,
          businessId: data.businessId,
          role: data.role,
          userId: data.userId,
          idempotent: data.idempotent === true,
        },
      };
    }
    return {
      ok: false,
      failure: { status: 502, error: "Invalid accept response" },
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (!error.response) {
        const message = error.message?.toLowerCase() ?? "";
        if (
          message.includes("access token") ||
          message.includes("unauthorized") ||
          message.includes("auth0")
        ) {
          return { ok: false, failure: "unauthorized" };
        }
        return { ok: false, failure: "network" };
      }

      if (error.response.status === 401) {
        return { ok: false, failure: "unauthorized" };
      }

      const body = error.response.data;
      const errorMessage =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof (body as { error: unknown }).error === "string"
          ? (body as { error: string }).error
          : "Failed to accept invitation";

      return {
        ok: false,
        failure: { status: error.response.status, error: errorMessage },
      };
    }

    return { ok: false, failure: "network" };
  }
}

function mockAccept(redeemSessionId: string): AcceptInvitationResult {
  if (redeemSessionId.includes("expired")) {
    return {
      ok: false,
      failure: { status: 410, error: "Redemption session has expired" },
    };
  }
  if (redeemSessionId.includes("revoked")) {
    return {
      ok: false,
      failure: { status: 403, error: "Redemption session has been revoked" },
    };
  }
  if (redeemSessionId.includes("mismatch")) {
    return {
      ok: false,
      failure: {
        status: 403,
        error: "Signed-in Google email does not match this invitation",
      },
    };
  }
  if (redeemSessionId.includes("consumed") || redeemSessionId.includes("replay")) {
    return {
      ok: false,
      failure: { status: 409, error: "Redemption session has been consumed" },
    };
  }
  return {
    ok: true,
    data: {
      invitationId: "00000000-0000-4000-8000-000000000001",
      businessId: "00000000-0000-4000-8000-0000000000aa",
      role: "member",
      userId: "00000000-0000-4000-8000-0000000000bb",
      idempotent: false,
    },
  };
}
