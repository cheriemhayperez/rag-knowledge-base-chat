
export type ChatHistoryRole = "user" | "assistant";

export type ChatHistoryMessage = {
  role: ChatHistoryRole;
  content: string;
};

export type AnswerStatus = "answered" | "insufficient";

export type AnswerQuestionInput = {
  businessId: string;
  question: string;
  limit?: number;
  documentIds?: string[];
  messages?: ChatHistoryMessage[];
};

export type AnswerSource = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  similarity: number;
  section: string;
};

export type AnswerQuestionResult = {
  businessId: string;
  question: string;
  retrievalQuery: string;
  answer: string;
  answerStatus: AnswerStatus;
  sources: AnswerSource[];
};

export type GroundedModelPayload = {
  status?: unknown;
  answer?: unknown;
  supportingChunkIndexes?: unknown;
};

export type RewritePayload = {
  dependsOnHistory?: unknown;
  retrievalQuery?: unknown;
  ambiguous?: unknown;
};