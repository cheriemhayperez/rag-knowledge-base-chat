"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { createBusiness } from "@/features/auth/api/businesses";
import { ONBOARDING_COPY } from "@/features/auth/constants";
import { onboardingFormErrorMessage } from "@/features/auth/onboarding-errors";
import type { OnboardingValues } from "@/features/auth/types/onboarding";
import { ApiError } from "@/lib/api/errors";
import {
  isValidBusinessSlug,
  slugFromBusinessName,
} from "@/lib/business-slug";

export function useOnboardingForm(onCreated: () => Promise<void> | void) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<OnboardingValues>({
    defaultValues: {
      name: "",
      industry: "",
      teamSize: "",
      useCase: "",
    },
    mode: "onSubmit",
  });

  async function onSubmit(values: OnboardingValues) {
    setFormError(null);

    const name = values.name.trim();
    const slug = slugFromBusinessName(name);

    if (!isValidBusinessSlug(slug)) {
      form.setError("name", {
        type: "validate",
        message: ONBOARDING_COPY.invalidSlug,
      });
      return;
    }

    try {
      await createBusiness({ name, slug });
      await onCreated();
    } catch (caught) {
      const message = onboardingFormErrorMessage(caught);

      if (caught instanceof ApiError && caught.status === 409) {
        const lower = caught.message.toLowerCase();

        if (lower.includes("slug")) {
          form.setError("name", {
            type: "server",
            message,
          });
          return;
        }
      }

      setFormError(message);
    }
  }

  return {
    form,
    formError,
    onSubmit,
  };
}
