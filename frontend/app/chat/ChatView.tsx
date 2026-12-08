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

type DocumentOption = {
  documentId: string;
  filename: string;
  status: string;
  chunkCount: number;
};

type SearchScope = "all" | "selected";

function formatTime(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function isReadyStatus(status: string): boolean {
  return status.trim().toLowerCase() === "ready";
}

/** One card per document — keep the strongest match. */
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

function answerParagraphs(content: string): string[] {
  return content
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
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
  const unique = uniqueSources(sources);
  if (unique.length === 0) {
    return null;
  }

  return (
    <div className={styles.sources}>
      <p className={styles.sourcesTitle}>Sources ({unique.length})</p>
      <ul className={styles.sourcesGrid}>
        {unique.map((source) => {
          const pageNumber = source.pageNumber ?? source.chunkIndex + 1;
          const section = source.section?.trim() || "Document excerpt";
          return (
            <li key={source.documentId} className={styles.sourceCard}>
              <span className={styles.sourceIcon}>
                <PdfIcon />
              </span>
              <span className={styles.sourceBody}>
                <span className={styles.sourceName}>{source.filename}</span>
                <span className={styles.sourceMeta}>
                  Page {pageNumber} · {section}
                </span>
              </span>
            </li>
          );
        })}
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
  const paragraphs = isUser ? [message.content] : answerParagraphs(message.content);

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
          <div className={styles.answerBody}>
            {paragraphs.map((paragraph, index) => (
              <p key={`${message.id}-${index}`} className={styles.answerParagraph}>
                {paragraph}
              </p>
            ))}
          </div>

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

function SuggestionRow({
  disabled,
  onPick,
  className,
}: {
  disabled: boolean;
  onPick: (value: string) => void;
  className: string;
}) {
  return (
    <div className={className}>
      <p className={styles.suggestionsLabel}>Try asking:</p>
      <div className={styles.suggestionList}>
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className={styles.suggestionChip}
            disabled={disabled}
            onClick={() => onPick(suggestion)}
          >
            {suggestion}
          </button>
        ))}
      </div>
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

  const [documents, setDocuments] = useState<DocumentOption[]>([]);
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [copyHint, setCopyHint] = useState<string | null>(null);

  const readyDocuments = documents.filter((doc) => isReadyStatus(doc.status));
  const pendingCount = documents.length - readyDocuments.length;
  const workspaceReady = readyDocuments.length > 0;

  function askOptions() {
    if (searchScope === "selected" && selectedIds.length > 0) {
      return { documentIds: selectedIds };
    }
    return {};
  }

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
          status: doc.status,
          chunkCount: doc.chunkCount,
        }));
        setDocuments(items);
        // Default remains All Documents — selection is optional.
        setSearchScope("all");
        setSelectedIds([]);
      } catch {
        if (!cancelled) {
          setDocuments([]);
          setSearchScope("all");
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
    const node = textareaRef.current;
    if (!node) {
      return;
    }
    node.style.height = "0px";
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
  }, [draft]);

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
        void sendDraft(askOptions());
      }
    }
  }

  function chooseAllDocuments() {
    setSearchScope("all");
    setSelectedIds([]);
  }

  function toggleDocument(id: string) {
    setSearchScope("selected");
    setSelectedIds((current) => {
      const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];
      // Clearing every checkbox returns to All Documents.
      if (next.length === 0) {
        setSearchScope("all");
      }
      return next;
    });
  }

  function selectReadyDocuments() {
    const readyIds = readyDocuments.map((doc) => doc.documentId);
    if (readyIds.length === 0 || readyIds.length === documents.length) {
      chooseAllDocuments();
      return;
    }
    setSearchScope("selected");
    setSelectedIds(readyIds);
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

  const selectorLabel =
    documents.length === 0
      ? "No documents"
      : searchScope === "all" || selectedIds.length === 0
        ? `All Documents (${documents.length})`
        : `${selectedIds.length} of ${documents.length} documents`;

  const composerHint =
    searchScope === "selected" && selectedIds.length > 0
      ? `Searching ${selectedIds.length} selected document${selectedIds.length === 1 ? "" : "s"} · Answers include sources`
      : "Searches across all your uploaded documents · Answers include sources";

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
            your documents by default — narrow the set anytime.
          </p>
        </div>

        <div className={styles.headerAside}>
          <span
            className={`${styles.readyBadge} ${
              workspaceReady ? "" : styles.readyBadgeMuted
            }`}
          >
            <span className={styles.readyDot} aria-hidden="true" />
            {workspaceReady
              ? `Ready (${readyDocuments.length})`
              : docsLoaded
                ? "No ready docs"
                : "Checking…"}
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
                      onClick={chooseAllDocuments}
                      disabled={documents.length === 0}
                    >
                      All documents
                    </button>
                    <button
                      type="button"
                      className={styles.pickerLink}
                      onClick={selectReadyDocuments}
                      disabled={readyDocuments.length === 0}
                    >
                      Ready only
                    </button>
                  </div>
                </div>

                <p className={styles.pickerNote}>
                  Default is all documents. Choosing specific PDFs is optional.
                  {pendingCount > 0
                    ? ` ${pendingCount} still processing and are skipped in retrieval.`
                    : null}
                </p>

                <label className={styles.scopeOption}>
                  <input
                    type="radio"
                    name="search-scope"
                    checked={searchScope === "all"}
                    onChange={chooseAllDocuments}
                  />
                  <span>
                    All Documents ({documents.length})
                    <span className={styles.scopeHint}>Recommended</span>
                  </span>
                </label>

                {documents.length === 0 ? (
                  <p className={styles.pickerEmpty}>
                    No documents yet.{" "}
                    <Link href="/documents">Upload on Documents</Link>
                  </p>
                ) : (
                  <ul className={styles.pickerList}>
                    {documents.map((doc) => {
                      const ready = isReadyStatus(doc.status);
                      const checked =
                        searchScope === "selected" &&
                        selectedIds.includes(doc.documentId);
                      return (
                        <li key={doc.documentId}>
                          <label
                            className={`${styles.pickerItem} ${
                              ready ? "" : styles.pickerItemDisabled
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!ready}
                              onChange={() => toggleDocument(doc.documentId)}
                            />
                            <span className={styles.pickerItemIcon}>
                              <PdfIcon />
                            </span>
                            <span className={styles.pickerItemText}>
                              <span className={styles.pickerItemName}>
                                {doc.filename}
                              </span>
                              <span
                                className={`${styles.docStatus} ${
                                  ready
                                    ? styles.docStatusReady
                                    : styles.docStatusPending
                                }`}
                              >
                                {ready ? "Ready for retrieval" : doc.status}
                              </span>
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
            onClick={() => void retryLast(askOptions())}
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

              <SuggestionRow
                className={styles.suggestions}
                disabled={!businessConfigured || sending}
                onPick={(value) => void sendQuestion(value, askOptions())}
              />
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
            <SuggestionRow
              className={styles.suggestionsInline}
              disabled={!businessConfigured || sending}
              onPick={(value) => void sendQuestion(value, askOptions())}
            />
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
              void sendDraft(askOptions());
            }
          }}
        >
          <div className={styles.inputShell}>
            <Link
              href="/documents"
              className={styles.attachButton}
              aria-label="Manage document uploads"
              title="Attach or manage documents"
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
          <p className={styles.hint}>{composerHint}</p>
        </form>
      </section>
    </>
  );
}
