import { expect, test } from "../fixtures/test-fixtures.js";
import { createSelectablePdf } from "../helpers/pdf.js";
import {
  INTERNET_ALLOWANCE_FILENAME,
  LEAVE_POLICY_FILENAME,
  LEAVE_POLICY_V2_FILENAME,
  createInternetAllowancePdf,
  createLeavePolicyPdf,
  createLeavePolicyV2Pdf,
} from "../fixtures/rag-facts.js";
import { TEST_BUSINESS_A } from "../helpers/db.js";
import { geminiMock } from "../mocks/state.mjs";
import { ingestDocument } from "../../src/services/ingestDocument.js";
import {
  INSUFFICIENT_INFORMATION_ANSWER,
  answerQuestion,
} from "../../src/services/answerQuestion.js";

test.describe("answerQuestion", () => {
  test("passes the question into retrieval and includes context when generating", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "Refund policy allows returns within 30 days.",
      ),
    });

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
    });

    expect(geminiMock.lastGenerateArgs?.contents).toMatch(
      /CONTEXT:[\s\S]*Refund policy allows returns within 30 days[\s\S]*RESOLVED QUESTION:[\s\S]*What is the refund policy\?/,
    );
    expect(result.answerStatus).toBe("answered");
    expect(result.answer.length).toBeGreaterThan(0);
    expect(result.answer).toMatch(/Refund policy|30 days/i);
    expect(result.sources).toEqual([
      expect.objectContaining({
        filename: "sample.pdf",
        chunkIndex: 0,
      }),
    ]);
    expect(result.sources[0]).not.toHaveProperty("content");
  });

  test("maps invalid Gemini JSON to insufficient without sources", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf("Refund policy allows returns within 30 days."),
    });
    geminiMock.generateImpl = async () => ({ text: "not-valid-json" });

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
    });

    expect(result.answerStatus).toBe("insufficient");
    expect(result.answer).toBe("not-valid-json");
    expect(result.sources).toEqual([]);
  });

  test("returns the insufficient-information answer when retrieval is empty", async () => {
    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "Unknown topic with no documents uploaded",
    });

    expect(geminiMock.lastGenerateArgs).toBeNull();
    expect(result.answer).toBe(INSUFFICIENT_INFORMATION_ANSWER);
    expect(result.sources).toEqual([]);
  });

  test("maps Gemini failures to ChatError 502", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf("Refund policy"),
    });
    geminiMock.failGenerate = true;

    await expect(
      answerQuestion({ businessId: TEST_BUSINESS_A, question: "refund?" }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringMatching(/Failed to generate an answer/i),
    });
  });

  test("propagates RetrieveError from retrieval", async () => {
    await expect(
      answerQuestion({
        businessId: "33333333-3333-4333-8333-333333333333",
        question: "refund?",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Business not found",
    });
  });

  test("includes partial-answer rules in the grounded prompt", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "leave-policy.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year.",
      ),
    });

    await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question:
        "What is the AcmeLeavePolicy AnnualLeaveAllowance and the dental reimbursement amount?",
    });

    const prompt = String(geminiMock.lastGenerateArgs?.contents ?? "");
    expect(prompt).toMatch(/PARTIAL ANSWERS/);
    expect(prompt).toMatch(/supports only some of them/i);
    expect(prompt).toMatch(/Do not invent, estimate, or guess missing information/i);
  });

  test("returns a partial answer with only the supporting source", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "leave-policy.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year.",
      ),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "cafeteria-menu.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "CafeteriaMenu today serves tomato soup and grilled cheese.",
      ),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      const leaveMatch = prompt.match(/\[(\d+)\] filename="leave-policy\.pdf"/);
      const leaveIndex = leaveMatch ? Number(leaveMatch[1]) : 1;
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year. The dental reimbursement amount is not available in the documents.",
          supportingChunkIndexes: [leaveIndex],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question:
        "What is the AcmeLeavePolicy AnnualLeaveAllowance and the dental reimbursement amount?",
    });

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/eighteen days/i);
    expect(result.answer).toMatch(/dental/i);
    expect(result.answer).not.toMatch(/\$\d+|dollar/i);
    expect(result.sources).toEqual([
      expect.objectContaining({ filename: "leave-policy.pdf" }),
    ]);
    expect(result.sources).toHaveLength(1);
  });

  test("returns insufficient with empty sources when all requested facts are missing", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "cafeteria-menu.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "CafeteriaMenu today serves tomato soup and grilled cheese.",
      ),
    });

    geminiMock.generateImpl = async () => ({
      text: JSON.stringify({
        status: "insufficient",
        answer:
          "I don't have enough information in the available documents to answer that question.",
        supportingChunkIndexes: [],
      }),
    });

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the overtime rate and the parental leave stipend?",
    });

    expect(result.answerStatus).toBe("insufficient");
    expect(result.sources).toEqual([]);
  });

  test("cites both documents when two requested facts are supported", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: INTERNET_ALLOWANCE_FILENAME,
      fileType: "application/pdf",
      data: createInternetAllowancePdf(),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      const leaveMatch = prompt.match(/\[(\d+)\] filename="leave-policy\.pdf"/);
      const internetMatch = prompt.match(
        /\[(\d+)\] filename="internet-allowance\.pdf"/,
      );
      const indexes = [leaveMatch?.[1], internetMatch?.[1]]
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0);
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "AnnualLeaveAllowance is eighteen days per year. InternetAllowance is fifty US dollars per month.",
          supportingChunkIndexes: indexes,
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "Summarize AnnualLeaveAllowance and InternetAllowance.",
    });

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/eighteen days/i);
    expect(result.answer).toMatch(/fifty US dollars/i);
    expect(result.sources.map((source) => source.filename).sort()).toEqual([
      INTERNET_ALLOWANCE_FILENAME,
      LEAVE_POLICY_FILENAME,
    ]);
  });

  test("includes conflicting-facts rules in the grounded prompt", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });

    await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the AcmeLeavePolicy AnnualLeaveAllowance?",
    });

    const prompt = String(geminiMock.lastGenerateArgs?.contents ?? "");
    expect(prompt).toMatch(/CONFLICTING FACTS/);
    expect(prompt).toMatch(/Do not choose one value as correct/i);
    expect(prompt).toMatch(
      /Do not assume newer documents.*"v2".*higher similarity/i,
    );
    expect(prompt).toMatch(/do not invent a conflict/i);
  });

  test("reports both leave allowances when conflict chunks are retrieved", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_V2_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyV2Pdf(),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      const leaveMatch = prompt.match(/\[(\d+)\] filename="leave-policy\.pdf"/);
      const leaveV2Match = prompt.match(
        /\[(\d+)\] filename="leave-policy-v2\.pdf"/,
      );
      const leaveIndex = leaveMatch ? Number(leaveMatch[1]) : 1;
      const leaveV2Index = leaveV2Match ? Number(leaveV2Match[1]) : 2;
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "The documents conflict on AcmeLeavePolicy AnnualLeaveAllowance. " +
            "leave-policy.pdf states eighteen days per calendar year. " +
            "leave-policy-v2.pdf states twenty two days per calendar year. " +
            "Neither document is treated as correct based on version or retrieval order.",
          supportingChunkIndexes: [leaveIndex, leaveV2Index],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the AcmeLeavePolicy AnnualLeaveAllowance?",
    });

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/eighteen days/i);
    expect(result.answer).toMatch(/twenty two days/i);
    expect(result.answer).toMatch(/conflict/i);
    expect(result.answer).not.toMatch(
      /correct (is|value)|prefer(?:s|ring)? (?:the )?v2|newer (?:document|policy) (?:is|takes)|v2 is (?:the )?correct/i,
    );
    expect(result.sources.map((source) => source.filename).sort()).toEqual(
      [LEAVE_POLICY_FILENAME, LEAVE_POLICY_V2_FILENAME].sort(),
    );
    expect(result.sources).toHaveLength(2);
  });

  test("does not invent a leave conflict for an unrelated internet question", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_V2_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyV2Pdf(),
    });
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: INTERNET_ALLOWANCE_FILENAME,
      fileType: "application/pdf",
      data: createInternetAllowancePdf(),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      const internetMatch = prompt.match(
        /\[(\d+)\] filename="internet-allowance\.pdf"/,
      );
      const internetIndex = internetMatch ? Number(internetMatch[1]) : 1;
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "InternetAllowance is fifty US dollars per month for full time remote employees only.",
          supportingChunkIndexes: [internetIndex],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the InternetAllowance?",
    });

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/fifty US dollars/i);
    expect(result.answer).not.toMatch(/eighteen|twenty two|conflict/i);
    expect(result.sources).toEqual([
      expect.objectContaining({ filename: INTERNET_ALLOWANCE_FILENAME }),
    ]);
    expect(result.sources).toHaveLength(1);
  });

  test("A01 uses the rewritten retrieval query for follow-up questions", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });

    const rewritten =
      "What is the AcmeLeavePolicy AnnualLeaveAllowance per calendar year?";

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      if (prompt.includes("REWRITE_RETRIEVAL_QUERY")) {
        return {
          text: JSON.stringify({
            dependsOnHistory: true,
            retrievalQuery: rewritten,
            ambiguous: false,
          }),
        };
      }
      const leaveMatch = prompt.match(/\[(\d+)\] filename="leave-policy\.pdf"/);
      const leaveIndex = leaveMatch ? Number(leaveMatch[1]) : 1;
      expect(prompt).toMatch(
        new RegExp(
          `RESOLVED QUESTION:\\n${rewritten.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
        ),
      );
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year.",
          supportingChunkIndexes: [leaveIndex],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "How many days is that?",
      messages: [
        {
          role: "user",
          content: "What is the AcmeLeavePolicy AnnualLeaveAllowance?",
        },
        {
          role: "assistant",
          content: "It is eighteen days per calendar year.",
        },
      ],
    });

    expect(result.retrievalQuery).toBe(rewritten);
    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/eighteen days/i);
    expect(geminiMock.lastEmbedArgs).toMatchObject({
      contents: rewritten,
    });
  });

  test("A02 falls back to the original question when rewrite Gemini fails", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: "sample.pdf",
      fileType: "application/pdf",
      data: createSelectablePdf(
        "Refund policy allows returns within 30 days of purchase.",
      ),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      if (prompt.includes("REWRITE_RETRIEVAL_QUERY")) {
        throw new Error("rewrite provider unavailable");
      }
      return {
        text: JSON.stringify({
          status: "answered",
          answer: "Refund policy allows returns within 30 days of purchase.",
          supportingChunkIndexes: [1],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "What is the refund policy?",
      messages: [
        { role: "user", content: "Tell me about returns." },
        { role: "assistant", content: "I can help with refund questions." },
      ],
    });

    expect(result.retrievalQuery).toBe("What is the refund policy?");
    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/30 days/i);
  });

  test("A03 keeps conversation history out of document evidence", async () => {
    await ingestDocument({
      businessId: TEST_BUSINESS_A,
      filename: LEAVE_POLICY_FILENAME,
      fileType: "application/pdf",
      data: createLeavePolicyPdf(),
    });

    geminiMock.generateImpl = async (args) => {
      const prompt = String(args?.contents ?? "");
      if (prompt.includes("REWRITE_RETRIEVAL_QUERY")) {
        return {
          text: JSON.stringify({
            dependsOnHistory: true,
            retrievalQuery: "What is the AcmeLeavePolicy AnnualLeaveAllowance?",
            ambiguous: false,
          }),
        };
      }

      expect(prompt).toMatch(/CONVERSATION \(not evidence\)/i);
      expect(prompt).toMatch(/not evidence/i);
      expect(prompt).toContain("99 days");
      expect(prompt).toMatch(/eighteen days/i);

      const leaveMatch = prompt.match(/\[(\d+)\] filename="leave-policy\.pdf"/);
      const leaveIndex = leaveMatch ? Number(leaveMatch[1]) : 1;
      return {
        text: JSON.stringify({
          status: "answered",
          answer:
            "AcmeLeavePolicy AnnualLeaveAllowance is eighteen days per calendar year.",
          supportingChunkIndexes: [leaveIndex],
        }),
      };
    };

    const result = await answerQuestion({
      businessId: TEST_BUSINESS_A,
      question: "How many annual leave days?",
      messages: [
        { role: "user", content: "Remind me about leave." },
        {
          role: "assistant",
          content: "Someone said annual leave is 99 days.",
        },
      ],
    });

    expect(result.answerStatus).toBe("answered");
    expect(result.answer).toMatch(/eighteen days/i);
    expect(result.answer).not.toMatch(/\b99\b/);
    expect(result.sources).toEqual([
      expect.objectContaining({ filename: LEAVE_POLICY_FILENAME }),
    ]);
  });
});
