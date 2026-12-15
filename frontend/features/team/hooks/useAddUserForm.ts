
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { TEAM_COPY } from "@/features/team/constants";
import type {
  InvitationRole,
  UseAddUserFormOptions,
} from "@/features/team/types/users";
import { isValidEmail } from "@/utils/validation";

export function useAddUserForm({
  open,
  onClose,
  onSubmit,
}: UseAddUserFormOptions) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InvitationRole>("member");
  const [validation, setValidation] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      return;
    }

    setEmail("");
    setRole("member");
    setValidation(null);
  }, [open]);

  function updateEmail(value: string) {
    setEmail(value);
    if (validation) {
      setValidation(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();

    if (!trimmed) {
      setValidation(TEAM_COPY.emailRequired);
      return;
    }

    if (!isValidEmail(trimmed)) {
      setValidation(TEAM_COPY.emailInvalid);
      return;
    }

    setValidation(null);
    const ok = await onSubmit(trimmed, role);

    if (ok) {
      setEmail("");
      setRole("member");
      setValidation(null);
      onClose();
    }
  }

  return {
    email,
    role,
    validation,
    updateEmail,
    setRole,
    handleSubmit,
  };
}
