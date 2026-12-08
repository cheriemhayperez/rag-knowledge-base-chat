"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Notice } from "@/components/Notice";
import { listDocuments } from "@/lib/api/documents";
import { useChat } from "@/hooks/useChat";
import type { ChatMessage, ChatSource } from "@/types/chat";
import styles from "./page.module.css";

const SUGGESTIONS = [
  "What are our remote work policies?",
  "Summarize the onboarding process",
  "What is the refund policy?",
];

function formatTime(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function ChatIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2l1.6 5.2L19 9l-5.4 1.8L12 16l-1.6-5.2L5 9l5.4-1.8L12 2zm7 9l.9 2.9L23 15l-3.1.9L19 19l-.9-3.1L15 15l3.1-.9L19 11zM5 14l1.1 3.4L9.5 18.5 6.1 19.6 5 23l-1.1-3.4L.5 18.5l3.4-1.1L5 14z" />
    </svg>
  );
}

function PaperclipIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.44 11.05l-8.49 8.49a5.25 5.25 0 0 1-7.42-7.42l8.84-8.84a3.5 3.5 0 0 1 4.95 4.95l-8.84 8.84a1.75 1.75 0 1 1-2.47-2.47l7.78-7.78" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  );
}

function ThumbUpIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 11v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3zm0 0V8a4 4 0 0 1 4-4l1 5h5.5a2 2 0 0 1 1.95 2.45l-1.2 5A2 2 0 0 1 16.3 18H7" />
    </svg>
  );
}

function ThumbDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 13V3h3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3zm0 0v3a4 4 0 0 1-4 4l-1-5H6.5a2 2 0 0 1-1.95-2.45l1.2-5A2 2 0 0 1 7.7 6H17" />
    </svg>
  );
}

function SourceCards({ sources }: { sources: ChatSource[] }) {
  return (
    <div className={styles.sources}>
      <p className={styles.sourcesTitle}>Sources ({sources.length})</p>
      <ul className={styles.sourcesGrid}>
        {sources.map((source) => (
          <li key={source.chunkId} className={styles.sourceCard}>
            <span className={styles.sourceIcon}>
              <PdfIcon />
            </span>
            <span className={styles.sourceBody}>
              <span className={styles.sourceName}>{source.filename}</span>
              <span className={styles.sourceMeta}>
                Chunk {source.chunkIndex + 1} ·{" "}
                {(source.similarity * 100).toFixed(0)}% match
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MessageBubble({
  message,
  onCopy,
}: {
  message: ChatMessage;
  onCopy: (text: string) => void;
}) {
  const isUser = message.role === "user";

  return (
    <div
      className={`${styles.row} ${isUser ? styles.rowUser : styles.rowAssistant}`}
    >
      {!isUser ? (
        <div className={styles.avatarAssistant} aria-hidden="true">
          <SparkleIcon />
        </div>
      ) : null}

      <div className={styles.messageStack}>
        <div
          className={`${styles.bubble} ${
            isUser ? styles.bubbleUser : styles.bubbleAssistant
          }`}
        >
          <div>{message.content}</div>
          {message.role === "assistant" &&
          message.sources &&
          message.sources.length > 0 ? (
            <SourceCards sources={message.sources} />
          ) : null}
        </div>

        <div
          className={`${styles.metaRow} ${
            isUser ? styles.metaRowUser : styles.metaRowAssistant
          }`}
        >
          {!isUser ? (
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.actionButton}
                aria-label="Helpful"
                title="Helpful"
              >
                <ThumbUpIcon />
              </button>
              <button
                type="button"
                className={styles.actionButton}
                aria-label="Not helpful"
                title="Not helpful"
              >
                <ThumbDownIcon />
              </button>
              <button
                type="button"
                className={styles.copyButton}
                onClick={() => onCopy(message.content)}
              >
                Copy response
              </button>
            </div>
          ) : null}
          <time className={styles.timestamp} dateTime={message.createdAt}>
            {formatTime(message.createdAt)}
          </time>
        </div>
      </div>

      {isUser ? (
        <div className={styles.avatarUser} aria-hidden="true">
          U
        </div>
      ) : null}
    </div>
  );
}

export function ChatView() {
  const {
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
  } = useChat();

  const threadRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerId = useId();

  const [documents, setDocuments] = useState<
    Array<{ documentId: string; filename: string }>
  >([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [copyHint, setCopyHint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDocs() {
      if (!businessConfigured) {
        setDocsLoaded(true);
        return;
      }
      try {
        const result = await listDocuments();
        if (cancelled) {
          return;
        }
        const items = result.documents.map((doc) => ({
          documentId: doc.documentId,
          filename: doc.filename,
        }));
        setDocuments(items);
        setSelectedIds(items.map((item) => item.documentId));
      } catch {
        if (!cancelled) {
          setDocuments([]);
          setSelectedIds([]);
        }
      } finally {
        if (!cancelled) {
          setDocsLoaded(true);
        }
      }
    }

    void loadDocs();
    return () => {
      cancelled = true;
    };
  }, [businessConfigured]);

  useEffect(() => {
    const node = threadRef.current;
    if (!node) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [messages, sending, error]);

  useEffect(() => {
    if (!pickerOpen) {
      return;
    }

    function onPointerDown(event: MouseEvent) {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setPickerOpen(false);
      }
    }

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setPickerOpen(false);
      }
    }

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pickerOpen]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        void sendDraft();
      }
    }
  }

  function toggleDocument(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function selectAllDocuments() {
    setSelectedIds(documents.map((doc) => doc.documentId));
  }

  function clearDocuments() {
    setSelectedIds([]);
  }

  async function onCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyHint("Copied");
      window.setTimeout(() => setCopyHint(null), 1500);
    } catch {
      setCopyHint(null);
    }
  }

  const selectedCount = selectedIds.length;
  const selectorLabel =
    documents.length === 0
      ? "No documents"
      : selectedCount === 0
        ? "No documents selected"
        : selectedCount === documents.length
          ? `All Documents (${documents.length})`
          : `${selectedCount} of ${documents.length} documents`;

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <div className={styles.titleRow}>
            <span className={styles.titleIcon} aria-hidden="true">
              <ChatIcon />
            </span>
            <h1 className={styles.title}>AI Chat</h1>
          </div>
          <p className={styles.lead}>
            Ask questions about your uploaded PDFs. We&apos;ll search across all
            your documents to find the best answer.
          </p>
        </div>

        <div className={styles.headerAside}>
          <span className={styles.readyBadge}>
            <span className={styles.readyDot} aria-hidden="true" />
            Ready
          </span>

          <div className={styles.picker} ref={pickerRef}>
            <button
              type="button"
              className={styles.pickerButton}
              aria-expanded={pickerOpen}
              aria-controls={pickerId}
              onClick={() => setPickerOpen((open) => !open)}
              disabled={!docsLoaded}
            >
              <span className={styles.pickerLabel}>{selectorLabel}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {pickerOpen ? (
              <div
                id={pickerId}
                className={styles.pickerMenu}
                role="dialog"
                aria-label="Select Documents"
              >
                <div className={styles.pickerHeader}>
                  <p className={styles.pickerTitle}>Select Documents</p>
                  <div className={styles.pickerActions}>
                    <button
                      type="button"
                      className={styles.pickerLink}
                      onClick={selectAllDocuments}
                      disabled={documents.length === 0}
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      className={styles.pickerLink}
                      onClick={clearDocuments}
                      disabled={selectedCount === 0}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {documents.length === 0 ? (
                  <p className={styles.pickerEmpty}>
                    No documents yet.{" "}
                    <Link href="/documents">Upload on Documents</Link>
                  </p>
                ) : (
                  <ul className={styles.pickerList}>
                    {documents.map((doc) => {
                      const checked = selectedIds.includes(doc.documentId);
                      return (
                        <li key={doc.documentId}>
                          <label className={styles.pickerItem}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleDocument(doc.documentId)}
                            />
                            <span className={styles.pickerItemIcon}>
                              <PdfIcon />
                            </span>
                            <span className={styles.pickerItemName}>
                              {doc.filename}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {!businessConfigured ? (
        <p className={styles.configError} role="alert">
          Set <code>NEXT_PUBLIC_BUSINESS_ID</code> in{" "}
          <code>frontend/.env.local</code> to an existing business UUID before
          chatting.
        </p>
      ) : null}

      {error ? (
        <div className={styles.errorActions}>
          <Notice variant="error" onDismiss={dismissError}>
            {error}
          </Notice>
          <button
            type="button"
            className={styles.retryButton}
            onClick={() => void retryLast()}
            disabled={sending || draft.trim().length === 0}
          >
            Retry
          </button>
        </div>
      ) : null}

      {copyHint ? (
        <p className={styles.copyToast} role="status">
          {copyHint}
        </p>
      ) : null}

      <section className={styles.panel} aria-label="Chat">
        <div
          ref={threadRef}
          className={styles.thread}
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.length === 0 && !sending ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Start a conversation</p>
              <p className={styles.emptyBody}>
                Ask a question about PDFs already uploaded for this business.
                Answers are grounded in your knowledge base.
              </p>
              <p className={styles.emptyBody}>
                Manage uploads on the Documents page.{" "}
                <Link className={styles.emptyLink} href="/documents">
                  Go to Documents
                </Link>
              </p>

              <div className={styles.suggestions}>
                <p className={styles.suggestionsLabel}>Try asking:</p>
                <div className={styles.suggestionList}>
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className={styles.suggestionChip}
                      disabled={!businessConfigured || sending}
                      onClick={() => void sendQuestion(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onCopy={onCopy}
            />
          ))}

          {messages.length > 0 && !sending ? (
            <div className={styles.suggestionsInline}>
              <p className={styles.suggestionsLabel}>Try asking:</p>
              <div className={styles.suggestionList}>
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className={styles.suggestionChip}
                    disabled={!businessConfigured || sending}
                    onClick={() => void sendQuestion(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {sending ? (
            <div className={`${styles.row} ${styles.rowAssistant}`}>
              <div className={styles.avatarAssistant} aria-hidden="true">
                <SparkleIcon />
              </div>
              <div
                className={`${styles.bubble} ${styles.bubbleAssistant}`}
                role="status"
                aria-label="Assistant is thinking"
              >
                <span className={styles.loading}>
                  Thinking
                  <span className={styles.dots} aria-hidden="true">
                    <span className={styles.dot} />
                    <span className={styles.dot} />
                    <span className={styles.dot} />
                  </span>
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <form
          className={styles.composer}
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) {
              void sendDraft();
            }
          }}
        >
          <div className={styles.inputShell}>
            <Link
              href="/documents"
              className={styles.attachButton}
              aria-label="Manage document uploads"
              title="Manage documents"
            >
              <PaperclipIcon />
            </Link>
            <textarea
              ref={textareaRef}
              id="chat-question"
              className={styles.textarea}
              aria-label="Question"
              placeholder="Ask a question about your documents..."
              value={draft}
              disabled={!businessConfigured || sending}
              rows={1}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button
              type="submit"
              className={styles.sendButton}
              disabled={!canSend}
            >
              <SendIcon />
              <span>{sending ? "Sending…" : "Send"}</span>
            </button>
          </div>
          <p className={styles.hint}>
            Searches across all your uploaded documents · Answers include
            sources
          </p>
        </form>
      </section>
    </>
  );
}
