export type ChatSource = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  similarity: number;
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
