import { ApiError } from "@/lib/api/errors";
import { ONBOARDING_COPY } from "./constants";

export function onboardingFormErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      const message = error.message.toLowerCase();
      if (message.includes("slug")) {
        return ONBOARDING_COPY.slugConflict;
      }
      return error.message || ONBOARDING_COPY.alreadyMember;
    }
    if (error.status === 400) {
      return error.message || ONBOARDING_COPY.badRequest;
    }
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return ONBOARDING_COPY.failed;
}
