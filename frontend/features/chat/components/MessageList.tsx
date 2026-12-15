"use client";

import { useEffect, useRef } from "react";
import {
  CHAT_COPY,
  EMPTY_SUGGESTIONS,
  FOLLOW_UPS,
} from "@/features/chat/constants";
import type { MessageListProps } from "@/features/chat/types/chat";
import { ChatMessage } from "./ChatMessage";
import { CheckIcon, DocIcon, SparkleIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { TypingIndicator } from "./TypingIndicator";
import styles from "./Chat.module.css";

export function MessageList({
  messages,
  sending,
  error = null,
  businessConfigured,
  docCountLabel,
  docsLoaded,
  workspaceReady,
  onAskSuggestion,
}: MessageListProps) {
  const threadRef = useRef<HTMLDivElement>(null);
  const isEmpty = messages.length === 0 && !sending;

  useEffect(() => {
    const node = threadRef.current;
    if (!node) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [messages, sending, error]);

  return (
    <div
      ref={threadRef}
      className={`${styles.thread} ${isEmpty ? "" : styles.threadWithMessages}`}
      aria-live="polite"
      aria-relevant="additions"
    >
      {isEmpty ? (
        <div className={styles.welcome}>
          <h1 className={styles.welcomeTitle}>{CHAT_COPY.welcomeTitle}</h1>
          <p className={styles.welcomeLead}>{CHAT_COPY.welcomeLead}</p>

          <div className={styles.statusPill} aria-live="polite">
            <span className={styles.statusPillLeft}>
              <DocIcon />
              Searching across {docCountLabel} documents
            </span>
            <span
              className={`${styles.statusPillRight} ${
                workspaceReady ? styles.statusPillReady : styles.statusPillMuted
              }`}
            >
              {workspaceReady ? <CheckIcon /> : null}
              {workspaceReady ? "Ready" : docsLoaded ? "Waiting" : "Loading"}
            </span>
          </div>

          <div className={styles.tryAsking}>
            <p className={styles.tryAskingLabel}>{CHAT_COPY.tryAskingLabel}</p>
            <div className={styles.suggestionGrid}>
              {EMPTY_SUGGESTIONS.map((suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  variant="ghost"
                  className={styles.suggestionCard}
                  disabled={!businessConfigured || sending}
                  onClick={() => onAskSuggestion(suggestion)}
                >
                  <span className={styles.suggestionIcon}>
                    <SparkleIcon size={18} />
                  </span>
                  <span>{suggestion}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {messages.map((message) => (
        <ChatMessage key={message.id} message={message} />
      ))}

      {messages.length > 0 && !sending ? (
        <div className={styles.followUps}>
          {FOLLOW_UPS.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              variant="ghost"
              className={styles.followUpChip}
              disabled={!businessConfigured || sending}
              onClick={() => onAskSuggestion(suggestion)}
            >
              <SparkleIcon size={13} />
              <span>{suggestion}</span>
            </Button>
          ))}
        </div>
      ) : null}

      {sending ? <TypingIndicator /> : null}
    </div>
  );
}
