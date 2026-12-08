import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

export class ChatPage {
  readonly page: Page;
  readonly questionInput: Locator;
  readonly submitButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.questionInput = page.getByLabel(/question/i);
    this.submitButton = page.getByRole("button", { name: /ask|send/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/chat");
  }

  async ask(question: string): Promise<void> {
    await this.questionInput.fill(question);
    await this.submitButton.click();
  }

  async expectAnswerMatching(pattern: RegExp): Promise<void> {
    await expect(this.page.getByText(pattern)).toBeVisible({
      timeout: 30_000,
    });
  }
}
