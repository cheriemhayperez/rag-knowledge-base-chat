import { test as base } from "@playwright/test";
import { ChatPage } from "../pages/ChatPage";
import { DocumentsPage } from "../pages/DocumentsPage";

type Fixtures = {
  documentsPage: DocumentsPage;
  chatPage: ChatPage;
};

export const test = base.extend<Fixtures>({
  documentsPage: async ({ page }, use) => {
    await use(new DocumentsPage(page));
  },
  chatPage: async ({ page }, use) => {
    await use(new ChatPage(page));
  },
});

export { expect } from "@playwright/test";
