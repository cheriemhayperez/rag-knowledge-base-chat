import { test } from "../fixtures/test-fixtures";


test.describe.skip("chat workflow (full stack)", () => {
  test("upload PDF, ask a question, see an answer", async ({
    documentsPage,
    chatPage,
  }) => {
    await documentsPage.goto();
    await documentsPage.expectLoaded();
    await chatPage.goto();
    await chatPage.expectLoaded();
  });
});
