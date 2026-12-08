import { expect, test } from "@playwright/test";
import { extractTextFromPdfData } from "../../src/utils/extractPdfText.js";
import {
  createInvalidPdfBytes,
  createSelectablePdf,
} from "../helpers/pdf.js";

test.describe("extractTextFromPdfData", () => {
  test("extracts selectable text from a valid PDF", async () => {
    const pdf = createSelectablePdf(
      "Refund policy allows returns within thirty days.",
    );
    const text = await extractTextFromPdfData(pdf);
    expect(text.toLowerCase()).toContain("refund policy");
    expect(text.toLowerCase()).toContain("thirty days");
  });

  test("rejects invalid PDF bytes", async () => {
    await expect(
      extractTextFromPdfData(createInvalidPdfBytes()),
    ).rejects.toBeTruthy();
  });
});
