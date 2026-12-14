"use client";

import { useState } from "react";
import { Button, Notice, Spinner } from "@/components/ui";
import { useUserManagement } from "@/features/team/hooks/useUserManagement";
import { AddUserDialog } from "./AddUserDialog";
import { InvitationsTable } from "./InvitationsTable";
import { MembersTable } from "./MembersTable";
import styles from "./UsersSection.module.css";

export function UsersSection() {
  const state = useUserManagement();
  const [dialogOpen, setDialogOpen] = useState(false);

  if (state.loading) {
    return (
      <div className={styles.loading} data-testid="users-loading">
        <Spinner size="sm" />
        Loading users…
      </div>
    );
  }

  if (state.forbidden) {
    return (
      <p className={styles.forbidden} data-testid="users-forbidden">
        You need an owner or admin role to manage users for this business.
      </p>
    );
  }

  return (
    <section className={styles.section} data-testid="users-section">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionCopy}>
          <h2 className={styles.sectionTitle}>Users</h2>
          <p className={styles.sectionLead}>
            Manage members and send invitations for your business.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={state.actionPending}
          onClick={() => setDialogOpen(true)}
          data-testid="add-user-button"
        >
          Add user
        </Button>
      </div>

      {state.error ? (
        <Notice variant="error" onDismiss={state.clearMessages}>
          {state.error}
        </Notice>
      ) : null}
      {state.success ? (
        <Notice variant="success" onDismiss={state.clearMessages}>
          {state.success}
        </Notice>
      ) : null}

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>Members</h3>
        <MembersTable
          members={state.members}
          actorRole={state.actorRole}
          pending={state.actionPending}
          onRevoke={(userId) => {
            void state.revokeMember(userId);
          }}
          onReactivate={(userId) => {
            void state.reactivateMember(userId);
          }}
        />
      </div>

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>Invitations</h3>
        <InvitationsTable
          invitations={state.invitations}
          pending={state.actionPending}
          onResend={(invitationId) => {
            void state.resend(invitationId);
          }}
          onCancel={(invitationId) => {
            void state.cancelInvite(invitationId);
          }}
        />
      </div>

      <AddUserDialog
        open={dialogOpen}
        pending={state.actionPending}
        onClose={() => setDialogOpen(false)}
        onSubmit={state.invite}
      />
    </section>
  );
}
