"use client";

import { useEffect, useRef, useState } from "react";
import { askQuestion } from "@/features/chat/api/chat";
import {
  clearChatSession,
  readChatSession,
  writeChatSession,
} from "@/features/chat/chat-session-cache";
import type {
  AskQuestionOptions,
  ChatHistoryMessage,
  ChatMessage,
} from "@/features/chat/types/chat";
import { CLIENT_MAX_HISTORY_MESSAGES } from "@/features/chat/constants";
import { useMembership } from "@/features/auth/hooks/useMembership";
import { ApiError } from "@/lib/api/errors";

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toHistoryPayload(messages: ChatMessage[]): ChatHistoryMessage[] {
  return messages
    .slice(-CLIENT_MAX_HISTORY_MESSAGES)
    .map((message) => ({
      role: message.role,
      content: message.content,
    }));
}

export function useChat() {
  const { selected, loading: membershipLoading } = useMembership();
  const businessId = selected?.businessId ?? "";
  const businessConfigured = businessId.length > 0;

  const cached = businessId ? readChatSession(businessId) : null;
  const [messages, setMessages] = useState<ChatMessage[]>(
    cached?.messages ?? [],
  );
  const [draft, setDraft] = useState(cached?.draft ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  const canSend =
    businessConfigured &&
    !membershipLoading &&
    !sending &&
    draft.trim().length > 0;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!businessId) {
      return;
    }
    writeChatSession(businessId, messages, draft);
  }, [businessId, messages, draft]);

  function dismissError() {
    setError(null);
  }

  function clearConversation() {
    abortRef.current?.abort();
    abortRef.current = null;
    sendingRef.current = false;
    setSending(false);
    setMessages([]);
    setError(null);
    setDraft("");
    clearChatSession();
  }

  async function sendQuestion(
    questionText: string,
    options: AskQuestionOptions = {},
  ) {
    const question = questionText.trim();
    if (!question || sendingRef.current) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    sendingRef.current = true;
    setSending(true);
    setError(null);
    setDraft("");

    const priorHistory = options.messages ?? toHistoryPayload(messages);

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);

    try {
      const result = await askQuestion(
        question,
        {
          ...options,
          messages: priorHistory,
        },
        controller.signal,
      );
      if (!mountedRef.current || controller.signal.aborted) {
        return;
      }
      const supportingSources =
        result.answerStatus === "insufficient" ? [] : result.sources;
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: result.answer,
        answerStatus: result.answerStatus,
        sources: supportingSources,
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (!mountedRef.current) {
        return;
      }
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
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      sendingRef.current = false;
      if (mountedRef.current) {
        setSending(false);
      }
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
    clearConversation,
  };
}
