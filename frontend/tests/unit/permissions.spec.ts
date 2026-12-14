import { expect, test } from "@playwright/test";
import {
  canAccessTeam,
  canReactivateMemberAccess,
  canRevokeMemberAccess,
  roleHasPermission,
} from "../../lib/permissions";

test.describe("permissions helpers", () => {
  test("owner has team + owner management", () => {
    expect(canAccessTeam("owner")).toBe(true);
    expect(roleHasPermission("owner", "manageOwners")).toBe(true);
    expect(roleHasPermission("owner", "accessSettings")).toBe(true);
  });

  test("admin has team but not owner management", () => {
    expect(canAccessTeam("admin")).toBe(true);
    expect(roleHasPermission("admin", "manageOwners")).toBe(false);
    expect(canRevokeMemberAccess("admin", "owner", "active")).toBe(false);
    expect(canRevokeMemberAccess("admin", "member", "active")).toBe(true);
    expect(canReactivateMemberAccess("admin", "member", "revoked")).toBe(true);
    expect(canReactivateMemberAccess("admin", "owner", "revoked")).toBe(false);
  });

  test("member cannot access team or manage users", () => {
    expect(canAccessTeam("member")).toBe(false);
    expect(roleHasPermission("member", "accessSettings")).toBe(false);
    expect(canRevokeMemberAccess("member", "member", "active")).toBe(false);
  });
});
