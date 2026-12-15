import type { ChatMessage } from "@/features/chat/types/chat";

type ChatSessionCache = {
  businessId: string;
  messages: ChatMessage[];
  draft: string;
};

let cache: ChatSessionCache | null = null;

export function readChatSession(
  businessId: string,
): Pick<ChatSessionCache, "messages" | "draft"> | null {
  if (!cache || cache.businessId !== businessId) {
    return null;
  }
  return { messages: cache.messages, draft: cache.draft };
}

export function writeChatSession(
  businessId: string,
  messages: ChatMessage[],
  draft: string,
): void {
  cache = { businessId, messages, draft };
}

export function clearChatSession(): void {
  cache = null;
}
