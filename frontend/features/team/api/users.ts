import { fetchJson } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/config";
import type {
  InvitationRole,
  ListInvitationsResult,
  ListMembersResult,
  ManagedInvitation,
  ManagedMember,
} from "@/features/team/types/users";

function jsonHeaders(): HeadersInit {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`;
}

function isMember(value: unknown): value is ManagedMember {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.userId === "string" &&
    (row.email === null || typeof row.email === "string") &&
    (row.role === "owner" || row.role === "admin" || row.role === "member") &&
    (row.status === "active" || row.status === "revoked") &&
    typeof row.createdAt === "string" &&
    typeof row.updatedAt === "string"
  );
}

function isInvitation(value: unknown): value is ManagedInvitation {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.email === "string" &&
    (row.role === "admin" || row.role === "member") &&
    (row.status === "pending" ||
      row.status === "accepted" ||
      row.status === "expired" ||
      row.status === "revoked") &&
    typeof row.expiresAt === "string" &&
    (row.emailLastSentAt === null || typeof row.emailLastSentAt === "string") &&
    (row.lastEmailError === null || typeof row.lastEmailError === "string") &&
    typeof row.createdAt === "string" &&
    typeof row.updatedAt === "string"
  );
}

function isListMembersResult(body: unknown): body is ListMembersResult {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return (
    typeof value.businessId === "string" &&
    Array.isArray(value.members) &&
    value.members.every(isMember)
  );
}

function isListInvitationsResult(body: unknown): body is ListInvitationsResult {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return (
    typeof value.businessId === "string" &&
    Array.isArray(value.invitations) &&
    value.invitations.every(isInvitation)
  );
}

function isInvitationEnvelope(
  body: unknown,
): body is { invitation: ManagedInvitation } {
  if (!body || typeof body !== "object") return false;
  return isInvitation((body as { invitation?: unknown }).invitation);
}

function isMemberEnvelope(body: unknown): body is { member: ManagedMember } {
  if (!body || typeof body !== "object") return false;
  return isMember((body as { member?: unknown }).member);
}

export async function listMembers(
  signal?: AbortSignal,
): Promise<ListMembersResult> {
  return fetchJson(
    apiUrl("/api/users/members"),
    {
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to list members",
      invalidFallback: "Unexpected members response from the server.",
    },
    isListMembersResult,
  );
}

export async function listInvitations(
  signal?: AbortSignal,
): Promise<ListInvitationsResult> {
  return fetchJson(
    apiUrl("/api/users/invitations"),
    {
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to list invitations",
      invalidFallback: "Unexpected invitations response from the server.",
    },
    isListInvitationsResult,
  );
}

export async function createInvitation(
  input: { email: string; role: InvitationRole },
  signal?: AbortSignal,
): Promise<ManagedInvitation> {
  const result = await fetchJson(
    apiUrl("/api/users/invitations"),
    {
      method: "POST",
      signal,
      headers: jsonHeaders(),
      body: JSON.stringify(input),
      errorFallback: "Failed to send invitation",
      invalidFallback: "Unexpected invitation response from the server.",
    },
    isInvitationEnvelope,
  );
  return result.invitation;
}

export async function resendInvitation(
  invitationId: string,
  signal?: AbortSignal,
): Promise<ManagedInvitation> {
  const result = await fetchJson(
    apiUrl(`/api/users/invitations/${encodeURIComponent(invitationId)}/resend`),
    {
      method: "POST",
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to resend invitation",
      invalidFallback: "Unexpected invitation response from the server.",
    },
    isInvitationEnvelope,
  );
  return result.invitation;
}

export async function revokeInvitation(
  invitationId: string,
  signal?: AbortSignal,
): Promise<ManagedInvitation> {
  const result = await fetchJson(
    apiUrl(`/api/users/invitations/${encodeURIComponent(invitationId)}/revoke`),
    {
      method: "POST",
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to revoke invitation",
      invalidFallback: "Unexpected invitation response from the server.",
    },
    isInvitationEnvelope,
  );
  return result.invitation;
}

export async function revokeMembership(
  userId: string,
  signal?: AbortSignal,
): Promise<ManagedMember> {
  const result = await fetchJson(
    apiUrl(`/api/users/members/${encodeURIComponent(userId)}/revoke`),
    {
      method: "POST",
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to revoke membership",
      invalidFallback: "Unexpected membership response from the server.",
    },
    isMemberEnvelope,
  );
  return result.member;
}

export async function reactivateMembership(
  userId: string,
  signal?: AbortSignal,
): Promise<ManagedMember> {
  const result = await fetchJson(
    apiUrl(`/api/users/members/${encodeURIComponent(userId)}/reactivate`),
    {
      method: "POST",
      signal,
      headers: jsonHeaders(),
      errorFallback: "Failed to reactivate membership",
      invalidFallback: "Unexpected membership response from the server.",
    },
    isMemberEnvelope,
  );
  return result.member;
}
