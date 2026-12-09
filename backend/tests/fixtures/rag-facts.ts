import { createSelectablePdf } from "../helpers/pdf.js";

/**
 * Shared RAG fact strings for mocked Playwright tests.
 * Keep Phase 1 eval PDFs under eval/fixtures/ untouched.
 */

export const LEAVE_POLICY_FILENAME = "leave-policy.pdf";
export const LEAVE_POLICY_V2_FILENAME = "leave-policy-v2.pdf";
export const INTERNET_ALLOWANCE_FILENAME = "internet-allowance.pdf";

/** AnnualLeaveAllowance = 18 days/year (conflicts with leave-policy-v2). */
export const LEAVE_POLICY_TEXT =
  "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year.";

/** AnnualLeaveAllowance = 22 days/year (conflicts with leave-policy). */
export const LEAVE_POLICY_V2_TEXT =
  "AcmeLeavePolicy AnnualLeaveAllowance is twenty two days per calendar year.";

export const INTERNET_ALLOWANCE_TEXT =
  "InternetAllowance is fifty US dollars per month for full time remote employees only.";

export function createLeavePolicyPdf(): Buffer {
  return createSelectablePdf(LEAVE_POLICY_TEXT);
}

export function createLeavePolicyV2Pdf(): Buffer {
  return createSelectablePdf(LEAVE_POLICY_V2_TEXT);
}

export function createInternetAllowancePdf(): Buffer {
  return createSelectablePdf(INTERNET_ALLOWANCE_TEXT);
}
