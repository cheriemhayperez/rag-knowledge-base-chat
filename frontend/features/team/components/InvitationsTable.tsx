"use client";

import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import type { ManagedInvitation } from "@/features/team/types/users";
import styles from "./UsersSection.module.css";

type InvitationsTableProps = {
  invitations: ManagedInvitation[];
  pending: boolean;
  onResend: (invitationId: string) => void;
  onCancel: (invitationId: string) => void;
};

function formatWhen(value: string): string {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

function statusLabel(status: ManagedInvitation["status"]): string {
  if (status === "revoked") return "cancelled";
  return status;
}

export function InvitationsTable({
  invitations,
  pending,
  onResend,
  onCancel,
}: InvitationsTableProps) {
  const visible = invitations.filter((row) => row.status !== "accepted");

  if (visible.length === 0) {
    return (
      <p className={styles.empty} data-testid="invitations-empty">
        No pending invitations.
      </p>
    );
  }

  return (
    <Table minWidth={720} data-testid="invitations-table">
      <TableHead>
        <TableRow>
          <TableHeader>Email</TableHeader>
          <TableHeader>Role</TableHeader>
          <TableHeader>Status</TableHeader>
          <TableHeader>Expires</TableHeader>
          <TableHeader>Actions</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {visible.map((invitation) => {
          const canAct = invitation.status === "pending";
          return (
            <TableRow key={invitation.id}>
              <TableCell>
                <div className={styles.stackCell}>
                  <span>{invitation.email}</span>
                  {invitation.lastEmailError ? (
                    <span className={styles.errorHint}>
                      Email error: {invitation.lastEmailError}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <Badge>{invitation.role}</Badge>
              </TableCell>
              <TableCell>
                <Badge
                  tone={
                    invitation.status === "pending"
                      ? "warning"
                      : invitation.status === "revoked"
                        ? "default"
                        : "danger"
                  }
                >
                  {statusLabel(invitation.status)}
                </Badge>
              </TableCell>
              <TableCell>{formatWhen(invitation.expiresAt)}</TableCell>
              <TableCell>
                {canAct ? (
                  <div className={styles.rowActions}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => onResend(invitation.id)}
                      data-testid={`resend-invite-${invitation.id}`}
                    >
                      Resend
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        const ok = window.confirm(
                          `Cancel invitation for ${invitation.email}? They will not be able to accept it.`,
                        );
                        if (ok) onCancel(invitation.id);
                      }}
                      data-testid={`cancel-invite-${invitation.id}`}
                    >
                      Cancel invitation
                    </Button>
                  </div>
                ) : (
                  <span className={styles.mutedAction}>—</span>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
