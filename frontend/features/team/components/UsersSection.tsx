"use client";

import { useState } from "react";
import { Button, Notice, Spinner } from "@/components/ui";
import { TEAM_COPY } from "@/features/team/constants";
import { useUserManagement } from "@/features/team/hooks/useUserManagement";
import { AddUser } from "./AddUser";
import { InvitationsSection } from "./InvitationsSection";
import { MembersSection } from "./MembersSection";
import styles from "./UsersSection.module.css";

export function UsersSection() {
  const state = useUserManagement();
  const [dialogOpen, setDialogOpen] = useState(false);

  if (state.loading) {
    return (
      <div className={styles.loading} data-testid="users-loading">
        <Spinner size="sm" />
        {TEAM_COPY.loading}
      </div>
    );
  }

  if (state.forbidden) {
    return (
      <p className={styles.forbidden} data-testid="users-forbidden">
        {TEAM_COPY.forbidden}
      </p>
    );
  }

  return (
    <section className={styles.section} data-testid="users-section">
      <div className={styles.sectionHeader}>
        <Button
          type="button"
          variant="primary"
          disabled={state.actionPending}
          onClick={() => setDialogOpen(true)}
          data-testid="add-user-button"
        >
          {TEAM_COPY.addButton}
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
        <h3 className={styles.blockTitle}>{TEAM_COPY.membersTitle}</h3>
        <MembersSection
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
        <h3 className={styles.blockTitle}>{TEAM_COPY.invitationsTitle}</h3>
        <InvitationsSection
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

      <AddUser
        open={dialogOpen}
        pending={state.actionPending}
        onClose={() => setDialogOpen(false)}
        onSubmit={state.invite}
      />
    </section>
  );
}
