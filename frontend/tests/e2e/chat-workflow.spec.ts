import { test } from "../fixtures/test-fixtures";
import { writeTempPdf } from "../fixtures/pdf";

test.describe.skip("chat workflow (no /chat UI yet)", () => {
  test("upload PDF, ask a question, see an answer", async ({
    documentsPage,
    chatPage,
  }) => {
    const pdfPath = writeTempPdf("chat-workflow.pdf");

    await documentsPage.gotoHomeRedirect();
    await documentsPage.expectLoaded();
    await documentsPage.uploadPdf(pdfPath);
    await documentsPage.expectUploadSuccess("chat-workflow.pdf");

    await chatPage.goto();
    await chatPage.ask("What is the refund policy?");
    await chatPage.expectAnswerMatching(/30 days|refund policy/i);
  });
});
