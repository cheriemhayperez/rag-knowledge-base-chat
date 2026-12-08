export type ChatSource = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  similarity: number;
  pageNumber?: number;
  section?: string;
};

export type ChatAnswerResult = {
  businessId: string;
  question: string;
  answer: string;
  sources: ChatSource[];
};

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  sources?: ChatSource[];
  createdAt?: string;
};

export type AskQuestionOptions = {
  /** Omit or pass [] to search all ready documents (default). */
  documentIds?: string[];
};
