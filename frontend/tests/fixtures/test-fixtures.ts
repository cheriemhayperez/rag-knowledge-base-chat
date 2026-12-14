import { test as base } from "@playwright/test";
import { ChatPage } from "../pages/ChatPage";
import { DocumentsPage } from "../pages/DocumentsPage";
import {
  createE2ESessionCookieValue,
  e2eSessionCookie,
  prepareE2EApiAuth,
} from "../helpers/auth-session";

type Fixtures = {
  documentsPage: DocumentsPage;
  chatPage: ChatPage;
  _authSession: void;
};


export const test = base.extend<Fixtures>({
  _authSession: [
    async ({ context }, use) => {
      const value = await createE2ESessionCookieValue();
      await context.addCookies([e2eSessionCookie(value)]);

      const { accessToken } = await prepareE2EApiAuth();
      await context.route("**/auth/access-token*", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            token: accessToken,
            token_type: "Bearer",
          }),
        });
      });

      await use();
    },
    { auto: true },
  ],
  documentsPage: async ({ page }, use) => {
    await use(new DocumentsPage(page));
  },
  chatPage: async ({ page }, use) => {
    await use(new ChatPage(page));
  },
});

export { expect } from "@playwright/test";
