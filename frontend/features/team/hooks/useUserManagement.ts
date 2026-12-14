"use client";

import { useCallback, useEffect, useState } from "react";
import { useMembership } from "@/features/auth";
import { ApiError } from "@/lib/api/errors";
import {
  createInvitation,
  listInvitations,
  listMembers,
  reactivateMembership,
  resendInvitation,
  revokeInvitation,
  revokeMembership,
} from "@/features/team/api/users";
import type {
  InvitationRole,
  ManagedInvitation,
  ManagedMember,
} from "@/features/team/types/users";
import type { MembershipRole } from "@/lib/permissions";

export type UserManagementState = {
  loading: boolean;
  actionPending: boolean;
  error: string | null;
  success: string | null;
  forbidden: boolean;
  businessId: string | null;
  actorRole: MembershipRole | null;
  members: ManagedMember[];
  invitations: ManagedInvitation[];
  reload: () => Promise<void>;
  clearMessages: () => void;
  invite: (email: string, role: InvitationRole) => Promise<boolean>;
  resend: (invitationId: string) => Promise<boolean>;
  cancelInvite: (invitationId: string) => Promise<boolean>;
  revokeMember: (userId: string) => Promise<boolean>;
  reactivateMember: (userId: string) => Promise<boolean>;
};

export function useUserManagement(): UserManagementState {
  const membership = useMembership();
  const canManage = membership.can("manageMembers");
  const businessId = canManage ? membership.selected?.businessId ?? null : null;
  const actorRole = membership.selected?.role ?? null;

  const [loading, setLoading] = useState(true);
  const [actionPending, setActionPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [invitations, setInvitations] = useState<ManagedInvitation[]>([]);

  const clearMessages = useCallback(() => {
    setError(null);
    setSuccess(null);
  }, []);

  const reload = useCallback(async () => {
    if (membership.loading) return;
    if (!businessId) {
      setForbidden(true);
      setMembers([]);
      setInvitations([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const [membersResult, invitationsResult] = await Promise.all([
        listMembers(),
        listInvitations(),
      ]);
      setMembers(membersResult.members);
      setInvitations(invitationsResult.invitations);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
        setMembers([]);
        setInvitations([]);
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to load user management",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [membership.loading, businessId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const runAction = useCallback(
    async (work: () => Promise<string>) => {
      if (!businessId) return false;
      setActionPending(true);
      clearMessages();
      try {
        const message = await work();
        setSuccess(message);
        await reload();
        return true;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Action failed. Try again.",
        );
        return false;
      } finally {
        setActionPending(false);
      }
    },
    [businessId, clearMessages, reload],
  );

  const invite = useCallback(
    (email: string, role: InvitationRole) =>
      runAction(async () => {
        await createInvitation({ email, role });
        return `Invitation sent to ${email.trim()}.`;
      }),
    [runAction],
  );

  const resend = useCallback(
    (invitationId: string) =>
      runAction(async () => {
        await resendInvitation(invitationId);
        return "Invitation resent.";
      }),
    [runAction],
  );

  const cancelInvite = useCallback(
    (invitationId: string) =>
      runAction(async () => {
        await revokeInvitation(invitationId);
        return "Invitation cancelled.";
      }),
    [runAction],
  );

  const revokeMember = useCallback(
    (userId: string) =>
      runAction(async () => {
        await revokeMembership(userId);
        return "Access revoked.";
      }),
    [runAction],
  );

  const reactivateMember = useCallback(
    (userId: string) =>
      runAction(async () => {
        await reactivateMembership(userId);
        return "Access restored.";
      }),
    [runAction],
  );

  return {
    loading: membership.loading || loading,
    actionPending,
    error,
    success,
    forbidden,
    businessId,
    actorRole,
    members,
    invitations,
    reload,
    clearMessages,
    invite,
    resend,
    cancelInvite,
    revokeMember,
    reactivateMember,
  };
}
