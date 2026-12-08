import { test } from "../fixtures/test-fixtures";
import { writeTempPdf } from "../fixtures/pdf";

test.describe("document upload workflow", () => {
  test("opens the app and uploads a PDF successfully", async ({
    documentsPage,
  }) => {
    const pdfPath = writeTempPdf();

    await documentsPage.goto();
    await documentsPage.expectLoaded();
    await documentsPage.uploadPdf(pdfPath);
    await documentsPage.expectUploadSuccess("e2e-sample.pdf");
  });
});
