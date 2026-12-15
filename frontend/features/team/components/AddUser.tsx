"use client";

import { useId } from "react";
import { Button, Form, Input, Modal, Select } from "@/components/ui";
import { INVITATION_ROLE_OPTIONS, TEAM_COPY } from "@/features/team/constants";
import { useAddUserForm } from "@/features/team/hooks/useAddUserForm";
import type { AddUserProps } from "@/features/team/types/users";
import styles from "./AddUser.module.css";

export function AddUser({ open, pending, onClose, onSubmit }: AddUserProps) {
  const emailId = useId();
  const roleId = useId();
  const form = useAddUserForm({ open, onClose, onSubmit });

  return (
    <Modal
      open={open}
      title={TEAM_COPY.addTitle}
      description={TEAM_COPY.addLead}
      onClose={onClose}
      closeDisabled={pending}
      testId="add-user-dialog"
    >
      <Form className={styles.form} onSubmit={form.handleSubmit}>
        <Input
          id={emailId}
          label={TEAM_COPY.emailLabel}
          type="email"
          autoComplete="email"
          value={form.email}
          disabled={pending}
          onChange={(event) => form.updateEmail(event.target.value)}
          placeholder={TEAM_COPY.emailPlaceholder}
          error={form.validation}
          data-testid="invite-email-input"
        />

        <Select
          id={roleId}
          label={TEAM_COPY.roleLabel}
          value={form.role}
          disabled={pending}
          onChange={(event) =>
            form.setRole(event.target.value === "admin" ? "admin" : "member")
          }
          options={INVITATION_ROLE_OPTIONS}
          data-testid="invite-role-select"
        />

        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={onClose}
          >
            {TEAM_COPY.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={pending}
            data-testid="invite-submit"
          >
            {pending ? TEAM_COPY.sending : TEAM_COPY.send}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
