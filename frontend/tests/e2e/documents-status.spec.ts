import { expect, test } from "../fixtures/test-fixtures";

const documentsApi = "**/api/documents**";
const businessId = "11111111-1111-4111-8111-111111111111";

test.describe("document list statuses and errors", () => {
  test("renders ready, processing, and failed statuses", async ({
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
          businessId,
          documents: [
            {
              documentId: "doc-ready",
              businessId,
              filename: "ready-guide.pdf",
              fileType: "application/pdf",
              status: "ready",
              chunkCount: 2,
              createdAt: "2026-12-09T00:00:00.000Z",
            },
            {
              documentId: "doc-processing",
              businessId,
              filename: "processing-guide.pdf",
              fileType: "application/pdf",
              status: "processing",
              chunkCount: 0,
              createdAt: "2026-12-09T00:00:00.000Z",
            },
            {
              documentId: "doc-failed",
              businessId,
              filename: "failed-guide.pdf",
              fileType: "application/pdf",
              status: "failed",
              chunkCount: 0,
              createdAt: "2026-12-09T00:00:00.000Z",
            },
          ],
        }),
      });
    });

    await documentsPage.goto();
    await documentsPage.expectListLoaded();
    await expect(page.getByRole("cell", { name: "ready-guide.pdf" })).toBeVisible();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(page.getByText("Processing", { exact: true })).toBeVisible();
    await expect(page.getByText("Failed", { exact: true })).toBeVisible();

    const readyRow = page.getByRole("row").filter({ hasText: "ready-guide.pdf" });
    const processingRow = page
      .getByRole("row")
      .filter({ hasText: "processing-guide.pdf" });
    const failedRow = page.getByRole("row").filter({ hasText: "failed-guide.pdf" });
    await expect(readyRow.getByText("Ready", { exact: true })).toBeVisible();
    await expect(
      processingRow.getByText("Processing", { exact: true }),
    ).toBeVisible();
    await expect(failedRow.getByText("Failed", { exact: true })).toBeVisible();
  });

  test("shows document list error when the API fails", async ({
    page,
    documentsPage,
  }) => {
    await page.route(documentsApi, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Failed to list documents" }),
      });
    });

    await documentsPage.goto();
    await expect(page.getByRole("alert").filter({ hasText: /Failed to list documents|Couldn’t load documents|Couldn't load documents/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/No documents yet/i)).toHaveCount(0);
  });
});
