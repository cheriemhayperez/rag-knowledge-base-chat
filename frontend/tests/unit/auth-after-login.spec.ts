import { expect, test } from "@playwright/test";
import {
  buildAfterLoginPath,
  resolvePostLoginDestination,
} from "../../lib/auth-after-login";

test.describe("after-login helpers", () => {
  test("resolvePostLoginDestination defaults and unwraps after-login", () => {
    expect(resolvePostLoginDestination(null)).toBe("/documents");
    expect(resolvePostLoginDestination("/chat")).toBe("/chat");
    expect(resolvePostLoginDestination("/auth/after-login")).toBe("/documents");
    expect(
      resolvePostLoginDestination("/auth/after-login?returnTo=%2Fteam"),
    ).toBe("/team");
  });

  test("unsafe external returnTo is rejected", () => {
    expect(resolvePostLoginDestination("https://evil.example/phish")).toBe(
      "/documents",
    );
    expect(resolvePostLoginDestination("//evil.example")).toBe("/documents");
    expect(buildAfterLoginPath("https://evil.example")).toBe(
      "/auth/after-login?returnTo=%2Fdocuments",
    );
  });
});
