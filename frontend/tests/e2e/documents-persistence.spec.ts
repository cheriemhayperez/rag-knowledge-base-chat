import { expect, test } from "../fixtures/test-fixtures";
import { writeTempPdf } from "../fixtures/pdf";

const documentsApi = "**/api/documents**";

const listedDoc = {
  documentId: "doc-persist-1",
  businessId: "11111111-1111-4111-8111-111111111111",
  filename: "persisted-guide.pdf",
  fileType: "application/pdf",
  status: "ready",
  chunkCount: 3,
  createdAt: "2026-12-09T00:00:00.000Z",
};

test.describe("document persistence", () => {
  test("loads existing documents when opening Documents", async ({
    page,
    documentsPage,
  }) => {
    await page.route(documentsApi, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: listedDoc.businessId,
          documents: [listedDoc],
        }),
      });
    });

    await documentsPage.goto();
    await documentsPage.expectLoaded();
    await documentsPage.expectListLoaded();
    await documentsPage.expectDocumentListed("persisted-guide.pdf");
  });

  test("keeps documents visible after navigating to chat and back", async ({
    page,
    documentsPage,
    chatPage,
  }) => {
    await page.route(documentsApi, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: listedDoc.businessId,
          documents: [listedDoc],
        }),
      });
    });

    await documentsPage.goto();
    await documentsPage.expectDocumentListed("persisted-guide.pdf");

    await chatPage.goto();
    await chatPage.expectLoaded();

    await documentsPage.goto();
    await documentsPage.expectListLoaded();
    await documentsPage.expectDocumentListed("persisted-guide.pdf");
  });

  test("keeps documents visible after a browser refresh", async ({
    page,
    documentsPage,
  }) => {
    await page.route(documentsApi, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: listedDoc.businessId,
          documents: [listedDoc],
        }),
      });
    });

    await documentsPage.goto();
    await documentsPage.expectDocumentListed("persisted-guide.pdf");
    await page.reload();
    await documentsPage.expectListLoaded();
    await documentsPage.expectDocumentListed("persisted-guide.pdf");
  });

  test("shows a newly uploaded document in the list", async ({
    documentsPage,
  }) => {
    const pdfPath = writeTempPdf("persist-upload.pdf");
    await documentsPage.goto();
    await documentsPage.expectLoaded();
    await documentsPage.expectListLoaded();
    await documentsPage.uploadPdf(pdfPath);
    await documentsPage.expectUploadSuccess("persist-upload.pdf");
  });
});

test.describe("chat over uploaded knowledge", () => {
  test("can ask about a previously uploaded document", async ({
    page,
    documentsPage,
    chatPage,
  }) => {
    const pdfPath = writeTempPdf("chat-refunds.pdf");
    await documentsPage.goto();
    await documentsPage.expectListLoaded();
    await documentsPage.uploadPdf(pdfPath);
    await documentsPage.expectUploadSuccess("chat-refunds.pdf");

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          question: "What is the refund policy?",
          answer:
            "Based on the documents, refund policy allows returns within 30 days.",
          sources: [
            {
              chunkId: "chunk-1",
              documentId: "doc-1",
              filename: "chat-refunds.pdf",
              chunkIndex: 0,
              similarity: 0.88,
            },
          ],
        }),
      });
    });

    await chatPage.goto();
    await chatPage.ask("What is the refund policy?");
    await chatPage.expectAnswerMatching(/30 days/i);
    await chatPage.expectSources("chat-refunds.pdf");
    await expect(chatPage.emptyState).toHaveCount(0);
  });
});
