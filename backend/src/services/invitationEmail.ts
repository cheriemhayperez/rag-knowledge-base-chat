import { Resend } from "resend";
import {
  getAppBaseUrl,
  getInviteFromEmail,
  getNodeEnv,
  getResendApiKey,
  getResendFromEmail,
  isTestEnv,
} from "../config/env.js";
import { pool } from "../config/database.js";
import { hashInvitationToken } from "../utils/invitationToken.js";
import {
  getInvitationById,
  InvitationError,
  type InvitationRecord,
} from "./invitations.js";


/** Resend's shared testing sender (not a secret). Dev/test only. */
export const RESEND_ONBOARDING_FROM =
  "KnowledgeBaseChat <onboarding@resend.dev>";

export type InvitationEmailSendInput = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type InvitationEmailSendResult = {
  id: string;
};

export type InvitationEmailClient = {
  send: (
    payload: InvitationEmailSendInput,
    options: { idempotencyKey: string },
  ) => Promise<InvitationEmailSendResult>;
};

let clientOverrideForTests: InvitationEmailClient | null = null;

export function setInvitationEmailClientForTests(
  client: InvitationEmailClient | null,
): void {
  if (!isTestEnv()) {
    throw new Error(
      "setInvitationEmailClientForTests is only available when NODE_ENV=test",
    );
  }
  clientOverrideForTests = client;
}

function currentNodeEnv(): string {
  return getNodeEnv();
}

function isProductionEnv(env = currentNodeEnv()): boolean {
  return env === "production";
}

export function isResendOnboardingFromAddress(from: string): boolean {
  const match = from.match(/<([^>]+)>/);
  const address = (match?.[1] ?? from).trim().toLowerCase();
  return address === "onboarding@resend.dev" || address.endsWith("@resend.dev");
}

export function resolveResendFromEmail(options?: {
  env?: string;
  fromEmail?: string | null;
  inviteFromEmail?: string | null;
}): string {
  const env = (options?.env ?? currentNodeEnv()).toLowerCase();
  const explicit =
    (options?.fromEmail !== undefined
      ? options.fromEmail
      : getResendFromEmail()
    )?.trim() ||
    (options?.inviteFromEmail !== undefined
      ? options.inviteFromEmail
      : getInviteFromEmail()
    )?.trim() ||
    "";

  if (isProductionEnv(env)) {
    if (!explicit) {
      throw new InvitationError(
        "RESEND_FROM_EMAIL is required in production (use a verified-domain sender)",
        503,
      );
    }
    if (isResendOnboardingFromAddress(explicit)) {
      throw new InvitationError(
        "Production RESEND_FROM_EMAIL must not use onboarding@resend.dev; set a verified-domain sender",
        503,
      );
    }
    return explicit;
  }

  return explicit || RESEND_ONBOARDING_FROM;
}

function readRequiredConfig(): {
  apiKey: string;
  from: string;
  appBaseUrl: string;
} {
  let apiKey: string;
  try {
    apiKey = getResendApiKey();
  } catch {
    throw new InvitationError("RESEND_API_KEY is not configured", 503);
  }
  const appBaseUrl = getAppBaseUrl() || "";

  if (!appBaseUrl) {
    throw new InvitationError("APP_BASE_URL is not configured", 503);
  }

  const from = resolveResendFromEmail();
  return { apiKey, from, appBaseUrl };
}

function createDefaultClient(apiKey: string): InvitationEmailClient {
  const resend = new Resend(apiKey);
  return {
    async send(payload, options) {
      const { data, error } = await resend.emails.send(
        {
          from: payload.from,
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        },
        { idempotencyKey: options.idempotencyKey },
      );
      if (error) {
        throw new Error(error.message || "Resend email send failed");
      }
      if (!data?.id) {
        throw new Error("Resend email send returned no id");
      }
      return { id: data.id };
    },
  };
}

function getClient(apiKey: string): InvitationEmailClient {
  if (clientOverrideForTests) {
    return clientOverrideForTests;
  }
  if (isTestEnv()) {
    throw new InvitationError(
      "Invitation email client is not configured for tests",
      503,
    );
  }
  return createDefaultClient(apiKey);
}

export function buildInvitationRedeemUrl(
  appBaseUrl: string,
  rawToken: string,
): string {
  const base = appBaseUrl.replace(/\/+$/, "");
  const url = new URL("/invite/redeem", `${base}/`);
  url.searchParams.set("token", rawToken.trim());
  return url.toString();
}

export function invitationEmailIdempotencyKey(
  invitationId: string,
  tokenHash: string,
): string {
  return `invite-email/${invitationId}/${tokenHash}`;
}

function truncateErrorMessage(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 500);
}

async function reloadInvitation(invitationId: string): Promise<InvitationRecord> {
  const invitation = await getInvitationById(invitationId);
  if (!invitation) {
    throw new InvitationError("Invitation not found after email update", 404);
  }
  return invitation;
}

async function markEmailSent(invitationId: string): Promise<InvitationRecord> {
  await pool.query(
    `UPDATE invitations
     SET email_last_sent_at = now(),
         last_email_error = NULL,
         updated_at = now()
     WHERE id = $1`,
    [invitationId],
  );
  return reloadInvitation(invitationId);
}

async function markEmailError(
  invitationId: string,
  message: string,
): Promise<InvitationRecord> {
  await pool.query(
    `UPDATE invitations
     SET last_email_error = $2,
         updated_at = now()
     WHERE id = $1`,
    [invitationId, truncateErrorMessage(message)],
  );
  return reloadInvitation(invitationId);
}

function renderInvitationEmail(options: {
  role: string;
  redeemUrl: string;
  expiresAt: Date;
}): { subject: string; html: string; text: string } {
  const expiresLabel = options.expiresAt.toUTCString();
  const subject = "You're invited to KnowledgeBaseChat";
  const text = [
    "You've been invited to join a KnowledgeBaseChat workspace.",
    `Role: ${options.role}`,
    "",
    "Open this secure link to accept (Google sign-in required):",
    options.redeemUrl,
    "",
    `This invitation expires on ${expiresLabel}.`,
    "",
    "If you did not expect this email, you can ignore it.",
  ].join("\n");
  const html = `
    <div style="font-family: system-ui, sans-serif; line-height: 1.5;">
      <p>You've been invited to join a KnowledgeBaseChat workspace.</p>
      <p><strong>Role:</strong> ${escapeHtml(options.role)}</p>
      <p>
        <a href="${escapeHtml(options.redeemUrl)}">Accept invitation</a>
      </p>
      <p style="color:#555;font-size:0.9rem;">
        This invitation expires on ${escapeHtml(expiresLabel)}.
      </p>
      <p style="color:#777;font-size:0.85rem;">
        If you did not expect this email, you can ignore it.
      </p>
    </div>
  `.trim();
  return { subject, html, text };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Send the invitation email for a freshly created/rotated raw token.
 * Updates email_last_sent_at only after Resend accepts the request.
 * On failure, preserves prior email_last_sent_at and stores last_email_error.
 * Never marks the invitation accepted.
 */
export async function sendInvitationEmail(options: {
  invitation: InvitationRecord;
  rawToken: string;
}): Promise<InvitationRecord> {
  const rawToken = options.rawToken.trim();
  if (!rawToken) {
    throw new InvitationError("Invitation token is required for email", 500);
  }

  let config: { apiKey: string; from: string; appBaseUrl: string };
  try {
    config = readRequiredConfig();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Email configuration error";
    return markEmailError(options.invitation.id, message);
  }

  const tokenHash = hashInvitationToken(rawToken);
  const idempotencyKey = invitationEmailIdempotencyKey(
    options.invitation.id,
    tokenHash,
  );
  const redeemUrl = buildInvitationRedeemUrl(config.appBaseUrl, rawToken);
  const content = renderInvitationEmail({
    role: options.invitation.role,
    redeemUrl,
    expiresAt: options.invitation.expiresAt,
  });

  try {
    const client = getClient(config.apiKey);
    await client.send(
      {
        from: config.from,
        to: options.invitation.email,
        subject: content.subject,
        html: content.html,
        text: content.text,
      },
      { idempotencyKey },
    );
    return markEmailSent(options.invitation.id);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send invitation email";
    console.error("Invitation email send failed:", {
      invitationId: options.invitation.id,
      message: truncateErrorMessage(message),
    });
    return markEmailError(options.invitation.id, message);
  }
}
