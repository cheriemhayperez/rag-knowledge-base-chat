import type { InvitationRole } from "@/features/team/types/users";

export const INVITATION_ROLE_OPTIONS: {
  value: InvitationRole;
  label: string;
}[] = [
  { value: "member", label: "Member (staff)" },
  { value: "admin", label: "Admin" },
];

export const TEAM_COPY = {
  addTitle: "Add user",
  addLead: "Send an invitation email. Recipients join with Google sign-in.",
  addButton: "Add user",
  emailLabel: "Email",
  emailPlaceholder: "name@example.com",
  emailRequired: "Email is required.",
  emailInvalid: "Enter a valid email address.",
  roleLabel: "Role",
  cancel: "Cancel",
  send: "Send invitation",
  sending: "Sending…",
  loading: "Loading users…",
  forbidden:
    "You need an owner or admin role to manage users for this business.",
  membersTitle: "Members",
  invitationsTitle: "Invitations",
} as const;
