export const CLIENT_MAX_HISTORY_MESSAGES = 6;

export const EMPTY_SUGGESTIONS = [
  "What is our company leave policy?",
  "Tell me about our remote work policy",
  "Summarize the product features",
  "What's in the API guide?",
] as const;

export const FOLLOW_UPS = [
  "Can you share the full policy?",
  "Are there any exceptions?",
  "What are the eligibility requirements?",
] as const;

export const CHAT_COPY = {
  welcomeTitle: "Chat with your knowledge base",
  welcomeLead:
    "Ask questions about your uploaded documents and get accurate answers with sources.",
  tryAskingLabel: "Try asking:",
  emptyPlaceholder: "Ask a question about your documents...",
  followUpPlaceholder: "Ask another question...",
  emptyHint: "Tip: You can ask questions about any of your uploaded documents.",
  searchingHint: (docCountLabel: string) =>
    `Searching all ${docCountLabel} documents for the best answer.`,
  sendLabel: "Send",
  sendingLabel: "Sending…",
} as const;
