"use client";

import { useState, type ReactNode } from "react";
import type { ChatMessage as ChatMessageType, ChatSource } from "@/features/chat/types/chat";
import {
  BrainAvatar,
  ChevronIcon,
  PdfFileIcon,
  UserAvatarIcon,
} from "@/components/icons";
import { Button } from "@/components/ui";
import { formatTime } from "@/utils/format";
import styles from "./Chat.module.css";

function uniqueSources(sources: ChatSource[]): ChatSource[] {
  const bestByDocument = new Map<string, ChatSource>();
  for (const source of sources) {
    const existing = bestByDocument.get(source.documentId);
    if (!existing || source.similarity > existing.similarity) {
      bestByDocument.set(source.documentId, source);
    }
  }
  return [...bestByDocument.values()].sort(
    (a, b) => b.similarity - a.similarity,
  );
}

type AnswerBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(
      <strong key={`b-${key}`} className={styles.answerStrong}>
        {match[1]}
      </strong>,
    );
    key += 1;
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

function parseAnswerBlocks(content: string): AnswerBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: AnswerBlock[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  function flushParagraph() {
    const text = paragraphLines.join(" ").trim();
    if (text.length > 0) {
      blocks.push({ type: "paragraph", text });
    }
    paragraphLines = [];
  }

  function flushList() {
    if (listItems.length === 0) {
      return;
    }
    if (listItems.length === 1) {
      blocks.push({ type: "paragraph", text: listItems[0]! });
    } else {
      blocks.push({ type: "list", items: listItems });
    }
    listItems = [];
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);

    if (bulletMatch) {
      flushParagraph();
      listItems.push(bulletMatch[1].trim());
      continue;
    }

    if (line.length === 0) {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

function AnswerContent({ content }: { content: string }) {
  const blocks = parseAnswerBlocks(content);

  return (
    <div className={styles.answerBody}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case "list":
            return (
              <ul key={`list-${index}`} className={styles.answerList}>
                {block.items.map((item, itemIndex) => (
                  <li
                    key={`item-${index}-${itemIndex}`}
                    className={styles.answerListItem}
                  >
                    {renderInlineMarkdown(item)}
                  </li>
                ))}
              </ul>
            );
          case "paragraph":
            return (
              <p key={`p-${index}`} className={styles.answerParagraph}>
                {renderInlineMarkdown(block.text)}
              </p>
            );
        }
      })}
    </div>
  );
}

function SourcePanel({ sources }: { sources: ChatSource[] }) {
  const unique = uniqueSources(sources);
  const [open, setOpen] = useState(true);
  if (unique.length === 0) {
    return null;
  }

  return (
    <div className={styles.sources}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={styles.sourcesToggle}
        aria-expanded={open}
        aria-controls="chat-source-panel"
        onClick={() => setOpen((value) => !value)}
        trailingIcon={
          <ChevronIcon
            size={14}
            direction={open ? "up" : "down"}
            className={open ? styles.chevronOpen : styles.chevronClosed}
          />
        }
      >
        <span className={styles.sourcesToggleLeft}>
          Sources ({unique.length})
        </span>
      </Button>
      {open ? (
        <ul id="chat-source-panel" className={styles.sourcesList}>
          {unique.map((source) => {
            const chunkLabel = `Chunk ${source.chunkIndex + 1}`;
            return (
              <li key={source.documentId} className={styles.sourceRow}>
                <span className={styles.sourceIcon}>
                  <PdfFileIcon size={22} />
                </span>
                <div className={styles.sourceText}>
                  <span className={styles.sourceName}>{source.filename}</span>
                  <span className={styles.sourceMeta}>{chunkLabel}</span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

type ChatMessageProps = {
  message: ChatMessageType;
};

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <div
      className={`${styles.row} ${isUser ? styles.rowUser : styles.rowAssistant}`}
    >
      {!isUser ? (
        <div className={styles.avatarAssistant} aria-hidden="true">
          <BrainAvatar />
        </div>
      ) : null}

      <div className={styles.messageColumn}>
        <div className={styles.messageMain}>
          <div
            className={`${styles.bubble} ${
              isUser ? styles.bubbleUser : styles.bubbleAssistant
            }`}
          >
            {isUser ? (
              <div className={styles.answerBody}>
                <p className={styles.answerParagraph}>{message.content}</p>
              </div>
            ) : (
              <>
                <p className={styles.assistantLabel}>AI Assistant</p>
                <AnswerContent content={message.content} />
              </>
            )}
            {message.role === "assistant" &&
            message.answerStatus !== "insufficient" &&
            message.sources &&
            message.sources.length > 0 ? (
              <SourcePanel sources={message.sources} />
            ) : null}
          </div>

          {isUser ? (
            <div className={styles.avatarUser} aria-hidden="true">
              <UserAvatarIcon />
            </div>
          ) : null}
        </div>

        <div
          className={`${styles.metaRow} ${
            isUser ? styles.metaRowUser : styles.metaRowAssistant
          }`}
        >
          <time className={styles.timestamp} dateTime={message.createdAt}>
            {formatTime(message.createdAt)}
          </time>
          {isUser ? (
            <span className={styles.readMarks} aria-hidden="true">
              ✓✓
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
