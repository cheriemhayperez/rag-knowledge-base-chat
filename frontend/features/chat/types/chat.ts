export type ChatSource = {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  similarity: number;
  section?: string;
};

export type ChatAnswerStatus = "answered" | "insufficient";

export type ChatHistoryRole = "user" | "assistant";

export type ChatHistoryMessage = {
  role: ChatHistoryRole;
  content: string;
};

export type ChatAnswerResult = {
  businessId: string;
  question: string;
  retrievalQuery?: string;
  answer: string;
  answerStatus?: ChatAnswerStatus;
  sources: ChatSource[];
};

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  answerStatus?: ChatAnswerStatus;
  sources?: ChatSource[];
  createdAt?: string;
};

export type AskQuestionOptions = {
  documentIds?: string[];
  messages?: ChatHistoryMessage[];
};

export type AnswerBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

export type ChatInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  canSend: boolean;
  sending: boolean;
  isEmpty: boolean;
  hint: string;
};

export type ChatMessageProps = {
  message: ChatMessage;
};

export type MessageListProps = {
  messages: ChatMessage[];
  sending: boolean;
  error?: string | null;
  businessConfigured: boolean;
  docCountLabel: string;
  docsLoaded: boolean;
  workspaceReady: boolean;
  onAskSuggestion: (question: string) => void;
};
