"use client";

import { useRef, useState } from "react";
import { ApiError } from "@/lib/api/documents";
import { askQuestion } from "@/lib/api/chat";
import { getBusinessId } from "@/lib/config";
import type { AskQuestionOptions, ChatMessage } from "@/types/chat";

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sendingRef = useRef(false);

  const businessConfigured = getBusinessId().length > 0;
  const canSend = businessConfigured && !sending && draft.trim().length > 0;

  function dismissError() {
    setError(null);
  }

  async function sendQuestion(
    questionText: string,
    options: AskQuestionOptions = {},
  ) {
    const question = questionText.trim();
    if (!question || sendingRef.current) {
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setError(null);
    setDraft("");

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);

    try {
      const result = await askQuestion(question, options);
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: result.answer,
        sources: result.sources,
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } catch (err) {
      setMessages((current) =>
        current.filter((message) => message.id !== userMessage.id),
      );
      setDraft(question);
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to generate chat answer.");
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function sendDraft(options: AskQuestionOptions = {}) {
    await sendQuestion(draft, options);
  }

  async function retryLast(options: AskQuestionOptions = {}) {
    const question = draft.trim();
    if (!question) {
      return;
    }
    await sendQuestion(question, options);
  }

  return {
    messages,
    draft,
    setDraft,
    sending,
    error,
    businessConfigured,
    canSend,
    sendDraft,
    sendQuestion,
    retryLast,
    dismissError,
  };
}
