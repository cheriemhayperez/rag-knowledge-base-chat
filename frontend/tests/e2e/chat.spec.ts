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
  answerStatus: "answered",
  sources: [
    {
      chunkId: "chunk-1",
      documentId: "doc-1",
      filename: "refunds.pdf",
      chunkIndex: 0,
      similarity: 0.91,
      section: "Refund policy",
    },
    {
      chunkId: "chunk-2",
      documentId: "doc-1",
      filename: "refunds.pdf",
      chunkIndex: 2,
      similarity: 0.82,
      section: "Returns window",
    },
  ],
};

const mockInsufficientEmptyRetrieval = {
  businessId: "11111111-1111-4111-8111-111111111111",
  question: "What is the company leave policy?",
  answer:
    "I don't have enough information in the available documents to answer that question.",
  answerStatus: "insufficient",
  sources: [],
};

const mockInsufficientWeakRetrieval = {
  businessId: "11111111-1111-4111-8111-111111111111",
  question: "What is the company leave policy?",
  answer:
    "I do not have enough information in the available documents to answer your question about the company leave policy.",
  answerStatus: "insufficient",
  sources: [],
};

const mockMultiDocument = {
  businessId: "11111111-1111-4111-8111-111111111111",
  question: "Summarize leave and remote work policies",
  answer:
    "Leave is 20 days per year. Remote work is allowed up to three days weekly.",
  answerStatus: "answered",
  sources: [
    {
      chunkId: "chunk-leave",
      documentId: "doc-leave",
      filename: "leave-policy.pdf",
      chunkIndex: 0,
      similarity: 0.93,
      section: "Annual leave",
    },
    {
      chunkId: "chunk-remote",
      documentId: "doc-remote",
      filename: "remote-work.pdf",
      chunkIndex: 1,
      similarity: 0.88,
      section: "Hybrid schedule",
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
    await expect(chatPage.questionInput).toHaveAttribute("id", "chat-question");
    await expect(page.getByText(/Try asking:/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /leave policy/i }),
    ).toBeVisible();
    await expect(page.getByText(/Searching across/i)).toBeVisible();
    await expect(page.getByText(/Connected to Gemini/i)).toHaveCount(0);
    await expect(page.getByText(/Prompt Library/i)).toHaveCount(0);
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
    await expect(chatPage.submitButton).toHaveAttribute("aria-busy", "true");
    await expect(chatPage.submitButton).toContainText(/Sending/i);
    await chatPage.expectUserMessage("What is the refund policy?");

    release?.();

    await chatPage.expectAnswerMatching(/30 days/i);
    await chatPage.expectSources("refunds.pdf");
    await expect(chatPage.loadingStatus).toHaveCount(0);
    await expect(chatPage.questionInput).toHaveValue("");
  });

  test("hides sources for insufficient answers with no relevant documents", async ({
    page,
    chatPage,
  }) => {
    await page.route(chatApi, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockInsufficientEmptyRetrieval),
      });
    });

    await chatPage.goto();
    await chatPage.ask("What is the company leave policy?");
    await chatPage.expectAnswerMatching(/enough information/i);
    await chatPage.expectNoSources();
    await expect(page.getByText(/parking\.pdf|refunds\.pdf/i)).toHaveCount(0);
  });

  test("hides sources when retrieved context is insufficient to answer", async ({
    page,
    chatPage,
  }) => {
    await page.route(chatApi, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockInsufficientWeakRetrieval),
      });
    });

    await chatPage.goto();
    await chatPage.ask("What is the company leave policy?");
    await chatPage.expectAnswerMatching(/enough information/i);
    await chatPage.expectNoSources();
  });

  test("shows all genuinely supporting sources for a multi-document answer", async ({
    chatPage,
  }) => {
    await chatPage.page.route(chatApi, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockMultiDocument),
      });
    });

    await chatPage.goto();
    await chatPage.ask("Summarize leave and remote work policies");
    await chatPage.expectAnswerMatching(/20 days/i);
    await chatPage.expectSources("leave-policy.pdf");
    await chatPage.expectSources("remote-work.pdf");
  });

  test("labels sources with Chunk N rather than Page N", async ({
    page,
    chatPage,
  }) => {
    await page.route(chatApi, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockSuccess),
      });
    });

    await chatPage.goto();
    await chatPage.ask("What is the refund policy?");
    await chatPage.expectSources("refunds.pdf");
    await expect(page.getByText(/^Page \d+$/)).toHaveCount(0);
    await expect(page.getByText(/^Chunk 1$/)).toBeVisible();
  });

  test("FU-13 sends bounded prior messages on follow-up asks", async ({
    page,
    chatPage,
  }) => {
    const bodies: unknown[] = [];

    await page.route(chatApi, async (route) => {
      const body = route.request().postDataJSON();
      bodies.push(body);
      const isFollowUp = bodies.length > 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          isFollowUp
            ? {
                ...mockSuccess,
                question: "How much monthly?",
                retrievalQuery: "What is the monthly annual leave accrual rate?",
                answer: "Employees accrue 1.25 days of annual leave per month.",
              }
            : {
                ...mockSuccess,
                question: "How many annual leave days?",
                answer:
                  "Employees receive 15 annual leave days per year, credited monthly at 1.25 days.",
              },
        ),
      });
    });

    await chatPage.goto();
    await chatPage.ask("How many annual leave days?");
    await chatPage.expectAnswerMatching(/15 annual leave days/i);
    await chatPage.ask("How much monthly?");
    // Follow-up text must be unique: the first answer also contains "1.25 days".
    await chatPage.expectAnswerMatching(/Employees accrue 1\.25 days/i);

    expect(bodies.length).toBe(2);
    const first = bodies[0] as { messages?: unknown; businessId?: unknown };
    const second = bodies[1] as {
      question: string;
      messages: Array<{ role: string; content: string }>;
      businessId?: unknown;
    };
    expect(first.businessId).toBeUndefined();
    expect(second.businessId).toBeUndefined();
    expect(first.messages === undefined || first.messages === null).toBeTruthy();
    expect(second.question).toBe("How much monthly?");
    expect(second.messages).toEqual([
      { role: "user", content: "How many annual leave days?" },
      {
        role: "assistant",
        content:
          "Employees receive 15 annual leave days per year, credited monthly at 1.25 days.",
      },
    ]);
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
