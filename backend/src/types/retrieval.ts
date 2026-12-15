import type { ChatHistoryMessage } from "./chat.js";

export type RetrieveChunksInput = {
  businessId: string;
  question: string;
  limit?: number;
  documentIds?: string[];
};

export type RetrievedChunk = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  similarity: number;
};

export type RetrieveChunksResult = {
  businessId: string;
  question: string;
  limit: number;
  results: RetrievedChunk[];
};

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export type RewriteRetrievalQueryInput = {
  question: string;
  messages: ChatHistoryMessage[];
};

export type RewriteRetrievalQueryResult = {
  dependsOnHistory: boolean;
  retrievalQuery: string;
  ambiguous: boolean;
};
