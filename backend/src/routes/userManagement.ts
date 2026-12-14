import { Router } from "express";
import { getRequestAuth } from "../middleware/authContext.js";
import {
  createBusinessInvitation,
  listInvitationsForBusiness,
  listMembersForBusiness,
  reactivateBusinessMembership,
  resendBusinessInvitation,
  revokeBusinessInvitation,
  revokeBusinessMembership,
  UserManagementError,
} from "../services/userManagement.js";
import type { InvitationRecord } from "../services/invitations.js";
import type { MemberListItem } from "../services/userManagement.js";

function serializeMember(member: MemberListItem) {
  return {
    userId: member.userId,
    email: member.email,
    role: member.role,
    status: member.status,
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  };
}

function serializeInvitation(invitation: InvitationRecord) {
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt.toISOString(),
    emailLastSentAt: invitation.emailLastSentAt
      ? invitation.emailLastSentAt.toISOString()
      : null,
    lastEmailError: invitation.lastEmailError,
    createdAt: invitation.createdAt.toISOString(),
    updatedAt: invitation.updatedAt.toISOString(),
  };
}

function handleError(res: {
  status: (code: number) => { json: (body: unknown) => void };
}, error: unknown, fallback: string): void {
  if (error instanceof UserManagementError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  const message = error instanceof Error ? error.message : fallback;
  console.error(`${fallback}:`, message);
  res.status(500).json({ error: fallback });
}

export const userManagementRouter = Router();

userManagementRouter.get("/members", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (auth.role !== "owner" && auth.role !== "admin") {
      res.status(403).json({ error: "Only owners and admins can manage users" });
      return;
    }
    const members = await listMembersForBusiness(auth.businessId);
    res.status(200).json({
      businessId: auth.businessId,
      members: members.map(serializeMember),
    });
  } catch (error) {
    handleError(res, error, "Failed to list members");
  }
});

userManagementRouter.get("/invitations", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (auth.role !== "owner" && auth.role !== "admin") {
      res.status(403).json({ error: "Only owners and admins can manage users" });
      return;
    }
    const invitations = await listInvitationsForBusiness(auth.businessId);
    res.status(200).json({
      businessId: auth.businessId,
      invitations: invitations.map(serializeInvitation),
    });
  } catch (error) {
    handleError(res, error, "Failed to list invitations");
  }
});

userManagementRouter.post("/invitations", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const email =
      typeof req.body?.email === "string" ? req.body.email : undefined;
    const role = typeof req.body?.role === "string" ? req.body.role : undefined;
    if (email === undefined) {
      res.status(400).json({ error: "email is required" });
      return;
    }
    if (role === undefined) {
      res.status(400).json({ error: "role is required" });
      return;
    }

    const invitation = await createBusinessInvitation({
      businessId: auth.businessId,
      invitedByUserId: auth.userId,
      email,
      role,
      actorRole: auth.role,
    });
    res.status(201).json({ invitation: serializeInvitation(invitation) });
  } catch (error) {
    handleError(res, error, "Failed to create invitation");
  }
});

userManagementRouter.post("/invitations/:invitationId/resend", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const invitation = await resendBusinessInvitation({
      businessId: auth.businessId,
      invitationId: req.params.invitationId ?? "",
      actorRole: auth.role,
    });
    res.status(200).json({ invitation: serializeInvitation(invitation) });
  } catch (error) {
    handleError(res, error, "Failed to resend invitation");
  }
});

userManagementRouter.post("/invitations/:invitationId/revoke", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const invitation = await revokeBusinessInvitation({
      businessId: auth.businessId,
      invitationId: req.params.invitationId ?? "",
      actorRole: auth.role,
    });
    res.status(200).json({ invitation: serializeInvitation(invitation) });
  } catch (error) {
    handleError(res, error, "Failed to revoke invitation");
  }
});

userManagementRouter.post("/members/:userId/revoke", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const member = await revokeBusinessMembership({
      businessId: auth.businessId,
      targetUserId: req.params.userId ?? "",
      actorUserId: auth.userId,
      actorRole: auth.role,
    });
    res.status(200).json({ member: serializeMember(member) });
  } catch (error) {
    handleError(res, error, "Failed to revoke membership");
  }
});

userManagementRouter.post("/members/:userId/reactivate", async (req, res) => {
  try {
    const auth = getRequestAuth(req);
    if (!auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const member = await reactivateBusinessMembership({
      businessId: auth.businessId,
      targetUserId: req.params.userId ?? "",
      actorRole: auth.role,
    });
    res.status(200).json({ member: serializeMember(member) });
  } catch (error) {
    handleError(res, error, "Failed to reactivate membership");
  }
});
