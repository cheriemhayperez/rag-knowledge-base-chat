export type InviteErrorReason =
  | "missing"
  | "invalid"
  | "expired"
  | "revoked"
  | "accepted"
  | "unavailable"
  | "mismatch"
  | "other_company"
  | "error";

export function inviteErrorMessage(reason: InviteErrorReason): string {
  switch (reason) {
    case "missing":
      return "This invitation link is missing a token.";
    case "invalid":
      return "This invitation link is invalid or no longer recognized.";
    case "expired":
      return "This invitation has expired. Ask your admin to send a new one.";
    case "revoked":
      return "This invitation has been revoked.";
    case "accepted":
      return "This invitation has already been accepted.";
    case "unavailable":
      return "We could not reach the invitation service. Please try again later.";
    case "mismatch":
      return "The signed-in Google account does not match this invitation.";
    case "other_company":
      return "This account already belongs to another company.";
    default:
      return "Something went wrong while opening this invitation.";
  }
}

export function reasonFromRedeemFailure(
  failure: { status: number } | "network",
): InviteErrorReason {
  if (failure === "network") {
    return "unavailable";
  }
  if (failure.status === 400) {
    return "missing";
  }
  if (failure.status === 403) {
    return "revoked";
  }
  if (failure.status === 409) {
    return "accepted";
  }
  if (failure.status === 410) {
    return "expired";
  }
  if (failure.status === 404) {
    return "invalid";
  }
  return "error";
}

export function reasonFromAcceptFailure(
  failure: { status: number; error?: string } | "network",
): InviteErrorReason {
  if (failure === "network") {
    return "unavailable";
  }
  if (failure.status === 400) {
    return "missing";
  }
  if (failure.status === 403) {
    const msg = (failure.error ?? "").toLowerCase();
    if (msg.includes("email") || msg.includes("match") || msg.includes("google")) {
      return "mismatch";
    }
    return "revoked";
  }
  if (failure.status === 409) {
    const msg = (failure.error ?? "").toLowerCase();
    if (msg.includes("another company") || msg.includes("already belongs")) {
      return "other_company";
    }
    return "accepted";
  }
  if (failure.status === 410) {
    return "expired";
  }
  if (failure.status === 404) {
    return "invalid";
  }
  return "error";
}

export function parseInviteErrorReason(
  value: string | null,
): InviteErrorReason {
  switch (value) {
    case "missing":
    case "invalid":
    case "expired":
    case "revoked":
    case "accepted":
    case "unavailable":
    case "mismatch":
    case "other_company":
    case "error":
      return value;
    default:
      return "error";
  }
}
