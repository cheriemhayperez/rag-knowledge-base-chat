import { expect, test } from "../fixtures/test-fixtures";
import { writeTempPdf } from "../fixtures/pdf";

test.describe("Bearer token on protected Express APIs", () => {
  test("GET /api/documents includes Authorization Bearer from getAccessToken", async ({
    page,
  }) => {
    let documentsAuth: string | undefined;

    await page.route("**/api/documents**", async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      documentsAuth = route.request().headers()["authorization"];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          documents: [],
        }),
      });
    });

    await page.goto("/documents", { waitUntil: "domcontentloaded" });
    await expect.poll(() => documentsAuth).toMatch(/^Bearer\s.+/);
  });

  test("POST /api/chat includes Authorization Bearer", async ({
    page,
    chatPage,
  }) => {
    let chatAuth: string | undefined;

    await page.route("**/api/documents**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          documents: [
            {
              documentId: "doc-1",
              businessId: "11111111-1111-4111-8111-111111111111",
              filename: "guide.pdf",
              fileType: "application/pdf",
              status: "ready",
              chunkCount: 1,
              createdAt: "2026-03-01T00:00:00.000Z",
            },
          ],
        }),
      });
    });

    await page.route("**/api/chat", async (route) => {
      chatAuth = route.request().headers()["authorization"];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          businessId: "11111111-1111-4111-8111-111111111111",
          question: "hello",
          answer: "world",
          answerStatus: "answered",
          sources: [],
        }),
      });
    });

    await chatPage.goto();
    await chatPage.expectLoaded();
    await chatPage.ask("hello");
    await expect.poll(() => chatAuth).toMatch(/^Bearer\s.+/);
  });

  test("POST /api/documents/upload includes Authorization Bearer", async ({
    page,
    documentsPage,
  }) => {
    let uploadAuth: string | undefined;
    const pdfPath = writeTempPdf("bearer-check.pdf");

    await page.route("**/api/documents**", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            businessId: "11111111-1111-4111-8111-111111111111",
            documents: [],
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route("**/api/documents/upload", async (route) => {
      uploadAuth = route.request().headers()["authorization"];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          documentId: "doc-upload-1",
          businessId: "11111111-1111-4111-8111-111111111111",
          filename: "bearer-check.pdf",
          fileType: "application/pdf",
          status: "ready",
          chunkCount: 1,
        }),
      });
    });

    await documentsPage.goto();
    await documentsPage.expectLoaded();
    await documentsPage.uploadPdf(pdfPath);
    await expect.poll(() => uploadAuth).toMatch(/^Bearer\s.+/);
  });
});
