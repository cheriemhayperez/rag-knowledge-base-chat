import type { Request } from "express";
import type { AuthContext } from "../types/auth.js";

export function setRequestAuth(req: Request, auth: AuthContext): void {
  Object.defineProperty(req, "auth", {
    value: auth,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

export function getRequestAuth(req: Request): AuthContext | undefined {
  const auth = (req as unknown as { auth?: AuthContext }).auth;
  if (
    !auth ||
    typeof auth.auth0Sub !== "string" ||
    typeof auth.userId !== "string" ||
    typeof auth.businessId !== "string" ||
    (auth.role !== "owner" &&
      auth.role !== "admin" &&
      auth.role !== "member")
  ) {
    return undefined;
  }
  return auth;
}
