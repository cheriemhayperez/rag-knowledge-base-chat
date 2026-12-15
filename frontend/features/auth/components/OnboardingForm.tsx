"use client";

import { Controller } from "react-hook-form";
import { ChevronIcon } from "@/components/icons";
import { Button, Form, Input, RadioGroup } from "@/components/ui";
import {
  INDUSTRIES,
  ONBOARDING_COPY,
  TEAM_SIZES,
  USE_CASES,
} from "@/features/auth/constants";
import { useOnboardingForm } from "@/features/auth/hooks/useOnboardingForm";
import type { OnboardingFormProps } from "@/features/auth/types/onboarding";
import styles from "./OnboardingForm.module.css";

export function OnboardingForm({ onCreated }: OnboardingFormProps) {
  const { form, formError, onSubmit } = useOnboardingForm(onCreated);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;

  return (
    <Form
      className={styles.form}
      onSubmit={handleSubmit(onSubmit)}
      error={formError}
      data-testid="onboarding-form"
    >
      <h2 className={styles.cardTitle}>{ONBOARDING_COPY.cardTitle}</h2>

      <Input
        id="onboarding-name"
        label={ONBOARDING_COPY.nameLabel}
        placeholder={ONBOARDING_COPY.namePlaceholder}
        autoComplete="organization"
        size="lg"
        className={styles.nameInput}
        disabled={isSubmitting}
        error={errors.name?.message}
        data-testid="onboarding-name"
        {...register("name", {
          required: ONBOARDING_COPY.nameRequired,
          validate: (value) => {
            if (!value.trim()) {
              return ONBOARDING_COPY.nameRequired;
            }
            return true;
          },
        })}
      />

      <Controller
        name="industry"
        control={control}
        rules={{ required: ONBOARDING_COPY.industryRequired }}
        render={({ field, fieldState }) => (
          <RadioGroup
            legend={ONBOARDING_COPY.industryLabel}
            options={INDUSTRIES}
            columns={2}
            name={field.name}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
            ref={field.ref}
            disabled={isSubmitting}
            error={fieldState.error?.message}
            data-testid="onboarding-industry"
          />
        )}
      />

      <Controller
        name="teamSize"
        control={control}
        rules={{ required: ONBOARDING_COPY.teamSizeRequired }}
        render={({ field, fieldState }) => (
          <RadioGroup
            legend={ONBOARDING_COPY.teamSizeLabel}
            options={TEAM_SIZES}
            columns={3}
            name={field.name}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
            ref={field.ref}
            disabled={isSubmitting}
            error={fieldState.error?.message}
            data-testid="onboarding-team-size"
          />
        )}
      />

      <Controller
        name="useCase"
        control={control}
        rules={{ required: ONBOARDING_COPY.useCaseRequired }}
        render={({ field, fieldState }) => (
          <RadioGroup
            legend={ONBOARDING_COPY.useCaseLabel}
            options={USE_CASES}
            columns={2}
            name={field.name}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
            ref={field.ref}
            disabled={isSubmitting}
            error={fieldState.error?.message}
            data-testid="onboarding-use-case"
          />
        )}
      />

      <div className={styles.actions}>
        <span className={styles.scrollHint} aria-hidden="true">
          <ChevronIcon direction="down" size={16} />
        </span>
        <Button
          type="submit"
          loading={isSubmitting}
          disabled={isSubmitting}
          trailingIcon={
            isSubmitting ? undefined : (
              <ChevronIcon direction="right" size={16} />
            )
          }
          data-testid="onboarding-submit"
        >
          {isSubmitting ? ONBOARDING_COPY.creating : ONBOARDING_COPY.continue}
        </Button>
      </div>
    </Form>
  );
}
