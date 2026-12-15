import type { MembershipRole } from "./auth.js";

export type UserStatus = "active" | "disabled";

export type UserRow = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: string;
};

export type AppUser = {
  id: string;
  auth0Sub: string;
  email: string | null;
  status: UserStatus;
};

export type ProvisionedUserResult =
  | { ok: true; user: AppUser }
  | { ok: false; statusCode: 401 | 403; error: string };

export type MemberListItem = {
  userId: string;
  email: string | null;
  role: MembershipRole;
  status: "active" | "revoked";
  createdAt: Date;
  updatedAt: Date;
};

export type MemberRow = {
  userId: string;
  email: string | null;
  role: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};
