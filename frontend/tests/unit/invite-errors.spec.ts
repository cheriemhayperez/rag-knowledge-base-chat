import { expect, test } from "@playwright/test";
import {
  parseInviteErrorReason,
  reasonFromAcceptFailure,
} from "../../lib/invite-errors";

test.describe("invitation error mapping", () => {
  test("maps already-accepted and other-company 409s separately", () => {
    expect(
      reasonFromAcceptFailure({
        status: 409,
        error: "Invitation already accepted",
      }),
    ).toBe("accepted");
    expect(
      reasonFromAcceptFailure({
        status: 409,
        error: "User already belongs to another company",
      }),
    ).toBe("other_company");
  });

  test("maps Google email mismatch and expired/revoked statuses", () => {
    expect(
      reasonFromAcceptFailure({
        status: 403,
        error: "Signed-in Google email does not match this invitation",
      }),
    ).toBe("mismatch");
    expect(
      reasonFromAcceptFailure({ status: 410, error: "Invitation has expired" }),
    ).toBe("expired");
    expect(
      reasonFromAcceptFailure({
        status: 403,
        error: "Invitation has been revoked",
      }),
    ).toBe("revoked");
  });

  test("parses other_company from the query string", () => {
    expect(parseInviteErrorReason("other_company")).toBe("other_company");
    expect(parseInviteErrorReason("accepted")).toBe("accepted");
  });
});
