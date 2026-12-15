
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

export type AddUserProps = {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (email: string, role: InvitationRole) => Promise<boolean>;
};

export type UseAddUserFormOptions = {
  open: boolean;
  onClose: () => void;
  onSubmit: (email: string, role: InvitationRole) => Promise<boolean>;
};

export type MembersSectionProps = {
  members: ManagedMember[];
  actorRole: ManagedMemberRole | null;
  pending: boolean;
  onRevoke: (userId: string) => void;
  onReactivate: (userId: string) => void;
};

export type InvitationsSectionProps = {
  invitations: ManagedInvitation[];
  pending: boolean;
  onResend: (invitationId: string) => void;
  onCancel: (invitationId: string) => void;
};

export type ListMembersResult = {
  businessId: string;
  members: ManagedMember[];
};

export type ListInvitationsResult = {
  businessId: string;
  invitations: ManagedInvitation[];
};
