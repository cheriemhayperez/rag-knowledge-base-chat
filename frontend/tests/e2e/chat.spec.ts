import { expect, test } from "../fixtures/test-fixtures";

const chatApi = "**/api/chat";
const documentsApi = "**/api/documents**";

const mockDocuments = {
  businessId: "11111111-1111-4111-8111-111111111111",
  documents: [
    {
      documentId: "doc-1",
      businessId: "11111111-1111-4111-8111-111111111111",
      filename: "refunds.pdf",
      fileType: "application/pdf",
      status: "ready",
      chunkCount: 4,
      createdAt: "2026-03-01T00:00:00.000Z",
    },
    {
      documentId: "doc-2",
      businessId: "11111111-1111-4111-8111-111111111111",
      filename: "handbook.pdf",
      fileType: "application/pdf",
      status: "processing",
      chunkCount: 0,
      createdAt: "2026-03-01T00:00:00.000Z",
    },
  ],
};

const mockSuccess = {
  businessId: "11111111-1111-4111-8111-111111111111",
  question: "What is the refund policy?",
  answer:
    "Based on the documents, refund policy allows returns within 30 days.",
  sources: [
    {
      chunkId: "chunk-1",
      documentId: "doc-1",
      filename: "refunds.pdf",
      chunkIndex: 0,
      similarity: 0.91,
      pageNumber: 1,
      section: "Refund policy",
    },
    {
      chunkId: "chunk-2",
      documentId: "doc-1",
      filename: "refunds.pdf",
      chunkIndex: 2,
      similarity: 0.82,
      pageNumber: 3,
      section: "Returns window",
    },
  ],
};

test.describe("AI chat", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(documentsApi, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockDocuments),
      });
    });
  });

  test("loads the chat page with an empty state", async ({
    page,
    chatPage,
  }) => {
    await chatPage.goto();
    await chatPage.expectLoaded();
    await expect(chatPage.submitButton).toBeDisabled();
    await expect(
      page.getByRole("button", { name: /All Documents/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Choose documents \(optional\)/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /company policies/i }),
    ).toBeVisible();
    await expect(page.getByText(/Connected to Gemini/i)).toBeVisible();
  });

  test("keeps send disabled for empty input", async ({ chatPage }) => {
    await chatPage.goto();
    await chatPage.expectLoaded();
    await chatPage.questionInput.fill("   ");
    await expect(chatPage.submitButton).toBeDisabled();
  });

  test("shows loading state then assistant answer and sources", async ({
    page,
    chatPage,
  }) => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    await page.route(chatApi, async (route) => {
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockSuccess),
      });
    });

    await chatPage.goto();
    await chatPage.expectLoaded();
    await chatPage.questionInput.fill("What is the refund policy?");
    await chatPage.submitButton.click();

    await expect(chatPage.loadingStatus).toBeVisible();
    await expect(chatPage.submitButton).toBeDisabled();
    await chatPage.expectUserMessage("What is the refund policy?");

    release?.();

    await chatPage.expectAnswerMatching(/30 days/i);
    await chatPage.expectSources("refunds.pdf");
    await expect(chatPage.loadingStatus).toHaveCount(0);
    await expect(chatPage.questionInput).toHaveValue("");
  });

  test("shows an API error, restores the question, and supports retry", async ({
    page,
    chatPage,
  }) => {
    let attempt = 0;

    await page.route(chatApi, async (route) => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({ error: "Failed to generate an answer" }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockSuccess),
      });
    });

    await chatPage.goto();
    await chatPage.ask("What is the refund policy?");

    await expect(chatPage.errorNotice).toContainText(/Failed to generate/i);
    await expect(chatPage.questionInput).toHaveValue(
      "What is the refund policy?",
    );
    await expect(chatPage.retryButton).toBeVisible();

    await chatPage.retryButton.click();
    await chatPage.expectAnswerMatching(/30 days/i);
    await expect(chatPage.errorNotice).toHaveCount(0);
  });
});
