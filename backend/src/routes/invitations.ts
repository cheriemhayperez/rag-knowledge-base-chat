import { Router, type RequestHandler } from "express";
import { acceptInvitation } from "../services/invitationAcceptance.js";
import { InvitationError } from "../services/invitations.js";
import { startInvitationRedemption } from "../services/invitationRedeemSessions.js";

export function createInvitationsRouter(
  verifyAccessToken: RequestHandler,
): Router {
  const invitationsRouter = Router();

  invitationsRouter.post("/redeem/start", async (req, res) => {
    try {
      const token =
        typeof req.body?.token === "string" ? req.body.token : undefined;
      if (token === undefined) {
        res.status(400).json({ error: "token is required" });
        return;
      }

      const result = await startInvitationRedemption(token);
      res.status(201).json({
        redeemSessionId: result.redeemSessionId,
        expiresAt: result.expiresAt.toISOString(),
        invitation: {
          id: result.invitation.id,
          role: result.invitation.role,
          expiresAt: result.invitation.expiresAt.toISOString(),
        },
      });
    } catch (error) {
      if (error instanceof InvitationError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }

      const message =
        error instanceof Error ? error.message : "Failed to start redemption";
      // Never log request bodies, tokens, or session material.
      console.error("Invitation redeem start failed:", message);
      res.status(500).json({ error: "Failed to start redemption" });
    }
  });


  invitationsRouter.post("/accept", verifyAccessToken, async (req, res) => {
    try {
      const redeemSessionId =
        typeof req.body?.redeemSessionId === "string"
          ? req.body.redeemSessionId
          : undefined;
      if (redeemSessionId === undefined) {
        res.status(400).json({ error: "redeemSessionId is required" });
        return;
      }

      const payload = req.authPayload;
      if (!payload) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      const result = await acceptInvitation({
        authPayload: payload,
        redeemSessionId,
      });

      res.status(200).json({
        invitationId: result.invitationId,
        businessId: result.businessId,
        role: result.role,
        userId: result.userId,
        idempotent: result.idempotent,
      });
    } catch (error) {
      if (error instanceof InvitationError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }

      const message =
        error instanceof Error ? error.message : "Failed to accept invitation";
      console.error("Invitation accept failed:", message);
      res.status(500).json({ error: "Failed to accept invitation" });
    }
  });

  return invitationsRouter;
}
