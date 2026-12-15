import { expect, test } from "@playwright/test";
import { ApiError } from "../../lib/api/errors";
import {
  classifyClientMeFailure,
  isAbortError,
} from "../../features/auth/classify-me-failure";

test.describe("classifyClientMeFailure", () => {
  test("401 and token errors are unauthorized, not membership deny", () => {
    expect(
      classifyClientMeFailure(
        new ApiError("Authentication required. Please sign in again.", 401),
      ),
    ).toBe("unauthorized");
  });

  test("403 disabled or revoked is membership deny", () => {
    expect(
      classifyClientMeFailure(new ApiError("User is disabled", 403)),
    ).toBe("deny_membership");
    expect(
      classifyClientMeFailure(
        new ApiError("Membership was revoked", 403),
      ),
    ).toBe("deny_membership");
  });

  test("403 unprovisioned needs onboarding", () => {
    expect(
      classifyClientMeFailure(
        new ApiError("User is not provisioned", 403),
      ),
    ).toBe("needs_onboarding");
  });

  test("network status 0 and 5xx are unavailable", () => {
    expect(
      classifyClientMeFailure(
        new ApiError(
          "Unable to reach the API. Check that the backend is running and try again.",
          0,
        ),
      ),
    ).toBe("unavailable");
    expect(
      classifyClientMeFailure(new ApiError("Failed to load your profile", 500)),
    ).toBe("unavailable");
    expect(
      classifyClientMeFailure(new ApiError("Too many requests", 429)),
    ).toBe("unavailable");
  });

  test("abort errors are detectable and not classified as deny", () => {
    const abort = new Error("Aborted");
    abort.name = "AbortError";
    expect(isAbortError(abort)).toBe(true);
    expect(classifyClientMeFailure(abort)).toBe("unavailable");
  });
});
