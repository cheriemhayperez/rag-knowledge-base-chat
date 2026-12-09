import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

export class ChatPage {
  readonly page: Page;
  readonly title: Locator;
  readonly questionInput: Locator;
  readonly submitButton: Locator;
  readonly emptyState: Locator;
  readonly loadingStatus: Locator;
  readonly errorNotice: Locator;
  readonly retryButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.title = page.getByRole("heading", {
      name: "Chat with your knowledge base",
    });
    this.questionInput = page.getByLabel("Question");
    this.submitButton = page.getByRole("button", { name: /send/i });
    this.emptyState = page.getByText(
      /Ask questions about your uploaded documents/i,
    );
    this.loadingStatus = page.getByRole("status", {
      name: /assistant is thinking/i,
    });
    this.errorNotice = page
      .getByRole("alert")
      .filter({ hasText: /failed|unable|error/i });
    this.retryButton = page.getByRole("button", { name: /^retry$/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/chat");
  }

  async expectLoaded(): Promise<void> {
    await expect(this.title).toBeVisible();
    await expect(this.questionInput).toBeVisible();
    await expect(this.emptyState).toBeVisible();
  }

  async ask(question: string): Promise<void> {
    await this.questionInput.fill(question);
    await this.submitButton.click();
  }

  async expectUserMessage(text: string): Promise<void> {
    await expect(this.page.getByText(text, { exact: true })).toBeVisible();
  }

  async expectAnswerMatching(pattern: RegExp): Promise<void> {
    await expect(this.page.getByText(pattern)).toBeVisible({
      timeout: 15_000,
    });
  }

  async expectSources(filename: string): Promise<void> {
    await expect(this.page.getByText(/^Sources \(\d+\)$/)).toBeVisible();
    const sourceRow = this.page
      .locator("li")
      .filter({ hasText: filename })
      .first();
    await expect(sourceRow).toBeVisible();
    await expect(sourceRow.getByText(/^Chunk \d+$/)).toBeVisible();
    await expect(sourceRow.getByText(/^Page \d+$/)).toHaveCount(0);
  }

  async expectNoSources(): Promise<void> {
    await expect(this.page.getByText(/^Sources \(\d+\)$/)).toHaveCount(0);
  }
}
