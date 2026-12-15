
export type InvitationRole = "admin" | "member";

export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";

export type InvitationRecord = {
  id: string;
  businessId: string;
  email: string;
  emailNormalized: string;
  role: InvitationRole;
  invitedByUserId: string;
  status: InvitationStatus;
  expiresAt: Date;
  acceptedUserId: string | null;
  acceptedAt: Date | null;
  acceptedAuth0Sub: string | null;
  lastEmailError: string | null;
  emailLastSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateInvitationInput = {
  businessId: string;
  invitedByUserId: string;
  email: string;
  role: string;
};

export type CreateInvitationResult = {
  invitation: InvitationRecord;
  rawToken: string;
};

export type ResendInvitationResult = {
  invitation: InvitationRecord;
  rawToken: string;
};

export type InvitationEmailSendInput = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type InvitationEmailSendResult = {
  id: string;
};

export type InvitationEmailClient = {
  send: (
    payload: InvitationEmailSendInput,
    options: { idempotencyKey: string },
  ) => Promise<InvitationEmailSendResult>;
};

export type RedeemInvitationMetadata = {
  id: string;
  businessId: string;
  role: InvitationRole;
  expiresAt: Date;
};

export type StartRedemptionResult = {
  redeemSessionId: string;
  invitation: RedeemInvitationMetadata;
  expiresAt: Date;
};

export type ValidatedRedeemSession = {
  sessionId: string;
  invitationId: string;
  sessionExpiresAt: Date;
  invitation: RedeemInvitationMetadata;
};

export type AcceptInvitationResult = {
  invitationId: string;
  businessId: string;
  role: InvitationRole;
  userId: string;
  idempotent: boolean;
};

export type InvitationLockRow = {
  id: string;
  businessId: string;
  emailNormalized: string;
  role: string;
  status: string;
  expiresAt: Date;
  acceptedAuth0Sub: string | null;
  acceptedUserId: string | null;
};

export type RedeemSessionRow = {
  id: string;
  invitationId: string;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
};

export type RedeemSessionLookupRow = {
  id: string;
  invitationId: string;
};

export type UserRow = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: string;
};

export type MembershipRow = {
  id: string;
  businessId: string;
  role: string;
  status: string;
};

export type RedemptionInvitationLockRow = {
  id: string;
  businessId: string;
  role: string;
  status: string;
  expiresAt: Date;
};

export type RedeemSessionLockHooksForTests = {
  /** After invitation FOR UPDATE is held (start + validate). */
  afterInvitationLocked?: () => Promise<void>;
  /** After unlocked session lookup in validate (before invitation lock). */
  afterUnlockedSessionLookup?: () => Promise<void>;
  /** After session FOR UPDATE is held in validate. */
  afterSessionLocked?: () => Promise<void>;
};