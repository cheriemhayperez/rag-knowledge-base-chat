import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

export class DocumentsPage {
  readonly page: Page;
  readonly title: Locator;
  readonly uploadHeading: Locator;
  readonly fileInput: Locator;
  readonly uploadSuccess: Locator;

  constructor(page: Page) {
    this.page = page;
    this.title = page.getByRole("heading", { name: "Documents", exact: true });
    this.uploadHeading = page.getByRole("heading", { name: "Upload PDF" });
    this.fileInput = page.locator('input[type="file"]');
    this.uploadSuccess = page
      .getByRole("status")
      .filter({ hasText: /Uploaded/i });
  }

  async goto(): Promise<void> {
    await this.page.goto("/documents");
  }

  async gotoHomeRedirect(): Promise<void> {
    await this.page.goto("/");
    await expect(this.page).toHaveURL(/\/documents/);
  }

  async expectLoaded(): Promise<void> {
    await expect(this.title).toBeVisible();
    await expect(this.uploadHeading).toBeVisible();
    await this.expectListLoaded();
  }

  async uploadPdf(filePath: string): Promise<void> {
    await this.fileInput.setInputFiles(filePath);
  }

  async expectUploadSuccess(filename: string): Promise<void> {
    await expect(this.uploadSuccess).toBeVisible({ timeout: 30_000 });
    await this.expectDocumentListed(filename);
  }

  async expectDocumentListed(filename: string): Promise<void> {
    await expect(
      this.page.getByRole("cell", { name: filename }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(this.page.getByText(/ready/i).first()).toBeVisible();
  }

  async expectListLoaded(): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Your documents" }),
    ).toBeVisible();
    await expect(this.page.getByText(/Loading documents/i)).toHaveCount(0, {
      timeout: 15_000,
    });
  }
}
