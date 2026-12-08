import { expect, test } from "../fixtures/test-fixtures.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { pool } from "../../src/config/database.js";
import { ingestDocument } from "../../src/services/ingestDocument.js";
import { retrieveChunks } from "../../src/services/retrieveChunks.js";

test.describe("database failure handling", () => {
  test("surfaces database failures while searching", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf("Refund policy allows returns within 30 days."),
    });

    const originalQuery = pool.query.bind(pool);
    pool.query = (async (sql: string | { text?: string }, params?: unknown[]) => {
      const text = typeof sql === "string" ? sql : String(sql?.text ?? sql);
      if (text.includes("document_chunks")) {
        throw new Error("db connection lost");
      }
      return originalQuery(sql as never, params as never);
    }) as typeof pool.query;

    try {
      await expect(
        retrieveChunks({ businessId: TEST_BUSINESS_A, question: "refund" }),
      ).rejects.toThrow(/db connection lost/);
    } finally {
      pool.query = originalQuery;
    }
  });
});
