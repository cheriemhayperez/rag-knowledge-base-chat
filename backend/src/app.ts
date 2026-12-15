import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { getCorsOrigins } from "./config/env.js";
import { createRequireAuth } from "./middleware/requireAuth.js";
import { createAuth0AccessTokenMiddleware } from "./middleware/verifyAccessToken.js";
import { authLoginAccessRouter } from "./routes/authLoginAccess.js";
import { businessesRouter } from "./routes/businesses.js";
import { chatRouter } from "./routes/chat.js";
import { documentsRouter } from "./routes/documents.js";
import { createInvitationsRouter } from "./routes/invitations.js";
import { meRouter } from "./routes/me.js";
import { retrieveRouter } from "./routes/retrieve.js";
import { userManagementRouter } from "./routes/userManagement.js";
import {
  logRequestEnd,
  logRequestStart,
  requestPath,
} from "./utils/logger.js";

export type CreateAppOptions = {
  verifyAccessToken?: RequestHandler;
};

export function createApp(options: CreateAppOptions = {}) {
  const app = express();

  app.use(helmet());
  const corsOrigins = getCorsOrigins();
  app.use(
    cors({
      origin: corsOrigins,
      credentials: false,
    }),
  );
  app.use(express.json());

  app.use((req, res, next) => {
    const path = requestPath(req.originalUrl || req.url);
    if (path === "/health") {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();
    logRequestStart(req.method, path);

    res.on("finish", () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      logRequestEnd(res.statusCode, req.method, path, durationMs);
    });

    next();
  });

  const verifyAccessToken =
    options.verifyAccessToken ?? createAuth0AccessTokenMiddleware();
  const requireAuth = createRequireAuth(verifyAccessToken);
  const invitationsRouter = createInvitationsRouter(verifyAccessToken);

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "knowledgebasechat-backend" });
  });

  app.use("/auth", authLoginAccessRouter);

  app.use("/api/me", verifyAccessToken, meRouter);
  app.use("/api/businesses", verifyAccessToken, businessesRouter);
  app.use("/api/invitations", invitationsRouter);
  app.use("/api/users", ...requireAuth, userManagementRouter);
  app.use("/api/documents", ...requireAuth, documentsRouter);
  app.use("/api/retrieve", ...requireAuth, retrieveRouter);
  app.use("/api/chat", ...requireAuth, chatRouter);

  return app;
}
