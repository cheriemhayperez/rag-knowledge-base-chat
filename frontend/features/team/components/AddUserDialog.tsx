"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import type { InvitationRole } from "@/features/team/types/users";
import styles from "./AddUserDialog.module.css";

type AddUserDialogProps = {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (email: string, role: InvitationRole) => Promise<boolean>;
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function AddUserDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: AddUserDialogProps) {
  const titleId = useId();
  const emailId = useId();
  const roleId = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitationRole>("member");
  const [validation, setValidation] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setValidation("Email is required.");
      return;
    }
    if (!isValidEmail(trimmed)) {
      setValidation("Enter a valid email address.");
      return;
    }
    setValidation(null);
    const ok = await onSubmit(trimmed, role);
    if (ok) {
      setEmail("");
      setRole("member");
      onClose();
    }
  }

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="add-user-dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className={styles.title}>
          Add user
        </h2>
        <p className={styles.lead}>
          Send an invitation email. Recipients join with Google sign-in.
        </p>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.label} htmlFor={emailId}>
            Email
          </label>
          <Input
            id={emailId}
            type="email"
            autoComplete="email"
            value={email}
            disabled={pending}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            data-testid="invite-email-input"
          />

          <label className={styles.label} htmlFor={roleId}>
            Role
          </label>
          <select
            id={roleId}
            className={styles.select}
            value={role}
            disabled={pending}
            onChange={(event) =>
              setRole(event.target.value === "admin" ? "admin" : "member")
            }
            data-testid="invite-role-select"
          >
            <option value="member">Member (staff)</option>
            <option value="admin">Admin</option>
          </select>

          {validation ? (
            <p className={styles.validation} role="alert">
              {validation}
            </p>
          ) : null}

          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={pending}
              data-testid="invite-submit"
            >
              {pending ? "Sending…" : "Send invitation"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
