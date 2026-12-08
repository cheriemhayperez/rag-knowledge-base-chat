"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Notice } from "@/components/Notice";
import { listDocuments } from "@/lib/api/documents";
import { useChat } from "@/hooks/useChat";
import type { ChatMessage, ChatSource } from "@/types/chat";
import styles from "./page.module.css";

const SUGGESTIONS: Array<{ label: string; icon: "bulb" | "chart" | "doc" }> = [
  { label: "What are our company policies?", icon: "bulb" },
  { label: "Summarize the product features", icon: "chart" },
  { label: "What's in the API guide?", icon: "doc" },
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

function RobotIcon() {
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <rect x="14" y="18" width="36" height="30" rx="12" fill="#EEF2FF" />
      <rect
        x="14"
        y="18"
        width="36"
        height="30"
        rx="12"
        stroke="#6366F1"
        strokeWidth="2"
      />
      <circle cx="26" cy="32" r="4" fill="#4F46E5" />
      <circle cx="38" cy="32" r="4" fill="#4F46E5" />
      <path
        d="M28 40h8"
        stroke="#4F46E5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M32 10v8" stroke="#6366F1" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="8" r="3" fill="#818CF8" />
      <path
        d="M10 30h4M50 30h4"
        stroke="#6366F1"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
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

function SuggestionIcon({ icon }: { icon: "bulb" | "chart" | "doc" }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (icon === "bulb") {
    return (
      <svg {...common}>
        <path d="M9 18h6" />
        <path d="M10 22h4" />
        <path d="M12 2a7 7 0 0 0-4 12c.6.6 1 1.3 1 2h6c0-.7.4-1.4 1-2a7 7 0 0 0-4-12z" />
      </svg>
    );
  }
  if (icon === "chart") {
    return (
      <svg {...common}>
        <path d="M4 19V5" />
        <path d="M4 19h16" />
        <path d="M8 15l4-5 3 3 5-7" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6L9 17l-5-5" />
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
  const paragraphs = isUser
    ? [message.content]
    : answerParagraphs(message.content);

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

function DocumentPickerMenu({
  pickerId,
  documents,
  readyDocuments,
  searchScope,
  selectedIds,
  pendingCount,
  onChooseAll,
  onSelectReady,
  onToggle,
}: {
  pickerId: string;
  documents: DocumentOption[];
  readyDocuments: DocumentOption[];
  searchScope: SearchScope;
  selectedIds: string[];
  pendingCount: number;
  onChooseAll: () => void;
  onSelectReady: () => void;
  onToggle: (id: string) => void;
}) {
  return (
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
            onClick={onChooseAll}
            disabled={documents.length === 0}
          >
            All documents
          </button>
          <button
            type="button"
            className={styles.pickerLink}
            onClick={onSelectReady}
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
                    onChange={() => onToggle(doc.documentId)}
                  />
                  <span className={styles.pickerItemIcon}>
                    <PdfIcon />
                  </span>
                  <span className={styles.pickerItemText}>
                    <span className={styles.pickerItemName}>{doc.filename}</span>
                    <span
                      className={`${styles.docStatus} ${
                        ready ? styles.docStatusReady : styles.docStatusPending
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
  const isEmpty = messages.length === 0 && !sending;
  const allReady =
    documents.length > 0 && pendingCount === 0 && readyDocuments.length > 0;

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
        setDocuments(
          result.documents.map((doc) => ({
            documentId: doc.documentId,
            filename: doc.filename,
            status: doc.status,
            chunkCount: doc.chunkCount,
          })),
        );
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
      ? "Choose documents (optional)"
      : searchScope === "all" || selectedIds.length === 0
        ? "Choose documents (optional)"
        : `${selectedIds.length} of ${documents.length} selected`;

  const allDocumentsLabel = `All Documents (${documents.length})`;

  const composerHint =
    searchScope === "selected" && selectedIds.length > 0
      ? `Searching ${selectedIds.length} selected document${selectedIds.length === 1 ? "" : "s"} · Answers include sources`
      : "Tip: You can ask about any of your uploaded documents. For example: “What is our leave policy?”";

  const statusLine = !docsLoaded
    ? "Checking documents…"
    : documents.length === 0
      ? "No documents uploaded yet"
      : allReady
        ? "All ready for retrieval"
        : `${readyDocuments.length} ready · ${pendingCount} processing`;

  const pickerShared = {
    pickerId,
    documents,
    readyDocuments,
    searchScope,
    selectedIds,
    pendingCount,
    onChooseAll: chooseAllDocuments,
    onSelectReady: selectReadyDocuments,
    onToggle: toggleDocument,
  };

  let emptyWelcome: ReactNode = null;
  if (isEmpty) {
    emptyWelcome = (
      <div className={styles.welcome}>
        <div className={styles.welcomeIcon}>
          <RobotIcon />
        </div>
        <h1 className={styles.welcomeTitle}>Chat with your knowledge base</h1>
        <p className={styles.welcomeLead}>
          Ask questions about your uploaded documents and get accurate answers
          with sources.
        </p>

        <div className={styles.statusPill} aria-live="polite">
          <span className={styles.statusPillLeft}>
            <PdfIcon />
            {docsLoaded
              ? `${documents.length} document${documents.length === 1 ? "" : "s"} available`
              : "Loading documents…"}
          </span>
          <span
            className={`${styles.statusPillRight} ${
              allReady ? styles.statusPillReady : styles.statusPillMuted
            }`}
          >
            {allReady ? <CheckIcon /> : null}
            {statusLine}
          </span>
        </div>

        <div className={styles.scopeBar} ref={pickerRef}>
          <span className={styles.scopeLabel}>Search in:</span>
          <button
            type="button"
            className={`${styles.scopeChip} ${
              searchScope === "all" ? styles.scopeChipActive : ""
            }`}
            onClick={chooseAllDocuments}
            disabled={!docsLoaded}
          >
            {allDocumentsLabel}
          </button>
          <div className={styles.picker}>
            <button
              type="button"
              className={`${styles.scopeSelect} ${
                searchScope === "selected" ? styles.scopeChipActive : ""
              }`}
              aria-expanded={pickerOpen}
              aria-controls={pickerId}
              onClick={() => setPickerOpen((open) => !open)}
              disabled={!docsLoaded}
            >
              <span>{selectorLabel}</span>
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
            {pickerOpen ? <DocumentPickerMenu {...pickerShared} /> : null}
          </div>
        </div>

        <div className={styles.suggestions}>
          <div className={styles.suggestionList}>
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion.label}
                type="button"
                className={styles.suggestionChip}
                disabled={!businessConfigured || sending}
                onClick={() => void sendQuestion(suggestion.label, askOptions())}
              >
                <SuggestionIcon icon={suggestion.icon} />
                <span>{suggestion.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {isEmpty ? (
        <div className={styles.topBar}>
          <span className={styles.connectedBadge}>
            <span className={styles.readyDot} aria-hidden="true" />
            Connected to Gemini
          </span>
        </div>
      ) : (
        <header className={styles.header}>
          <div className={styles.headerMain}>
            <div className={styles.titleRow}>
              <span className={styles.titleIcon} aria-hidden="true">
                <ChatIcon />
              </span>
              <h1 className={styles.title}>AI Chat</h1>
            </div>
            <p className={styles.lead}>
              Searching your knowledge base. Narrow the document set anytime.
            </p>
          </div>

          <div className={styles.headerAside} ref={pickerRef}>
            <span
              className={`${styles.readyBadge} ${
                readyDocuments.length > 0 ? "" : styles.readyBadgeMuted
              }`}
            >
              <span className={styles.readyDot} aria-hidden="true" />
              {readyDocuments.length > 0
                ? `Ready (${readyDocuments.length})`
                : docsLoaded
                  ? "No ready docs"
                  : "Checking…"}
            </span>

            <div className={styles.picker}>
              <button
                type="button"
                className={styles.pickerButton}
                aria-expanded={pickerOpen}
                aria-controls={pickerId}
                onClick={() => setPickerOpen((open) => !open)}
                disabled={!docsLoaded}
              >
                <span className={styles.pickerLabel}>
                  {searchScope === "all" || selectedIds.length === 0
                    ? allDocumentsLabel
                    : `${selectedIds.length} of ${documents.length} documents`}
                </span>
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
              {pickerOpen ? <DocumentPickerMenu {...pickerShared} /> : null}
            </div>
          </div>
        </header>
      )}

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
          {emptyWelcome}

          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onCopy={onCopy}
            />
          ))}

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
