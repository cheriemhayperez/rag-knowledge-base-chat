import type { InviteIconTone } from "@/features/auth/types/invite";
import type { InviteErrorReason } from "@/lib/invite-errors";

export const MEMBERSHIP_POLL_MS = 30_000;

export const INDUSTRIES = [
  "Technology / IT",
  "Retail / E-commerce",
  "Healthcare",
  "Education",
  "Finance / Accounting",
  "Real Estate",
  "Professional Services",
  "Other",
] as const;

export const TEAM_SIZES = [
  "Just me",
  "2–5 people",
  "6–10 people",
  "11–25 people",
  "26–50 people",
  "More than 50",
] as const;

export const USE_CASES = [
  "Customer support",
  "Internal company knowledge",
  "Employee onboarding and training",
  "Product documentation",
  "Frequently asked questions",
  "Other",
] as const;

export const ONBOARDING_COPY = {
  eyebrow: "Workspace setup",
  title: "Let’s get to know your business",
  lead: "Tell us a little about your business to personalize your workspace.",
  cardTitle: "Your business information",
  nameLabel: "1. What is your business name?",
  namePlaceholder: "e.g. Acme Digital Solutions",
  industryLabel: "2. What type of business do you have?",
  teamSizeLabel: "3. How many people are on your team?",
  useCaseLabel: "4. What will you use KnowledgeBaseChat for?",
  nameRequired: "Business name is required.",
  industryRequired: "Choose a business type.",
  teamSizeRequired: "Choose a team size.",
  useCaseRequired: "Choose a use case.",
  invalidSlug:
    "Enter a business name with letters or numbers. Symbols alone cannot be used.",
  continue: "Continue",
  creating: "Creating…",
  openingTitle: "Opening your documents...",
  openingLead: "Your workspace is ready. Please wait...",
  slugConflict:
    "A workspace with a similar name already exists. Try a more specific business name.",
  alreadyMember:
    "You already belong to a company. KnowledgeBaseChat allows one workspace per account.",
  badRequest: "Check the business name and try again.",
  failed: "Failed to create business",
} as const;

export const INVITE_COPY = {
  continue: "Continue to workspace",
  signIn: "Sign in",
  back: "Back to sign in",
  help: "Need help? Contact your workspace administrator.",
  acceptedHasAccess:
    "You already have access to a workspace. Continue there — this invitation does not grant a second company.",
  acceptedNoAccess:
    "You do not have access to that workspace. Ask an owner or admin for a new invitation if you still need to join.",
} as const;

export const INVITE_TITLES: Record<InviteErrorReason, string> = {
  accepted: "Invitation already used",
  expired: "Invitation expired",
  revoked: "Invitation cancelled",
  mismatch: "Wrong Google account",
  other_company: "You already have a workspace",
  unavailable: "Invitation service unavailable",
  missing: "Invitation unavailable",
  invalid: "Invitation unavailable",
  error: "Invitation unavailable",
};

export const INVITE_ICON_TONES: Record<InviteErrorReason, InviteIconTone> = {
  accepted: "success",
  expired: "warning",
  mismatch: "warning",
  other_company: "warning",
  revoked: "danger",
  unavailable: "danger",
  missing: "danger",
  invalid: "danger",
  error: "danger",
};

export const INVITE_DETAILS: Record<InviteErrorReason, string> = {
  accepted:
    "This invitation has already been accepted. It cannot be used again.",
  expired:
    "This invitation has expired. Ask an owner or admin to send a new one.",
  revoked:
    "This invitation was cancelled. Ask an owner or admin if you still need access.",
  mismatch:
    "Sign in with the Google account that matches the invited email. Access is not granted for a different account.",
  other_company:
    "This account already belongs to a company. KnowledgeBaseChat allows one workspace per person.",
  unavailable:
    "We couldn’t verify this invitation right now. Please try again later.",
  missing: "This invitation link is missing a token.",
  invalid: "This invitation link is invalid or no longer recognized.",
  error: "Something went wrong while opening this invitation.",
};
