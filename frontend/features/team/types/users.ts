export type ManagedMemberRole = "owner" | "admin" | "member";
export type ManagedMemberStatus = "active" | "revoked";
export type InvitationRole = "admin" | "member";
export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";

export type ManagedMember = {
  userId: string;
  email: string | null;
  role: ManagedMemberRole;
  status: ManagedMemberStatus;
  createdAt: string;
  updatedAt: string;
};

export type ManagedInvitation = {
  id: string;
  email: string;
  role: InvitationRole;
  status: InvitationStatus;
  expiresAt: string;
  emailLastSentAt: string | null;
  lastEmailError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ListMembersResult = {
  businessId: string;
  members: ManagedMember[];
};

export type ListInvitationsResult = {
  businessId: string;
  invitations: ManagedInvitation[];
};
