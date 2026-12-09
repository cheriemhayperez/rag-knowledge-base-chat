"use client";

import { Button, Notice } from "@/components/ui";
import { ChatInput } from "@/features/chat/components/ChatInput";
import { MessageList } from "@/features/chat/components/MessageList";
import { CHAT_COPY } from "@/features/chat/constants";
import { useChat } from "@/features/chat/hooks/useChat";
import { useDocuments } from "@/features/documents/hooks/useDocuments";
import styles from "./Chat.module.css";

export function ChatContainer() {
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
    clearConversation,
  } = useChat();

  const {
    documents,
    loading: docsLoading,
    loaded: docsLoaded,
    error: docsError,
    dismissError: dismissDocsError,
    readyCount,
  } = useDocuments();

  const isEmpty = messages.length === 0 && !sending;
  const workspaceReady = readyCount > 0;
  const docCountLabel = docsLoaded ? String(documents.length) : "…";
  const composerHint = isEmpty
    ? CHAT_COPY.emptyHint
    : CHAT_COPY.searchingHint(docCountLabel);

  return (
    <>
      {!businessConfigured ? (
        <Notice variant="info" className={styles.configBanner}>
          Set <code>NEXT_PUBLIC_BUSINESS_ID</code> in{" "}
          <code>frontend/.env.local</code> to an existing business UUID before
          chatting.
        </Notice>
      ) : null}

      {docsError ? (
        <div className={styles.errorActions}>
          <Notice variant="error" onDismiss={dismissDocsError}>
            {docsError}
          </Notice>
        </div>
      ) : null}

      {error ? (
        <div className={styles.errorActions}>
          <Notice variant="error" onDismiss={dismissError}>
            {error}
          </Notice>
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => void retryLast()}
            disabled={sending || draft.trim().length === 0}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <section className={styles.panel} aria-label="Chat">
        {!isEmpty ? (
          <div className={styles.clearRow}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearConversation}
              disabled={sending}
            >
              Clear chat
            </Button>
          </div>
        ) : null}

        <MessageList
          messages={messages}
          sending={sending}
          error={error}
          businessConfigured={businessConfigured}
          docCountLabel={docsLoading && !docsLoaded ? "…" : docCountLabel}
          docsLoaded={docsLoaded}
          workspaceReady={workspaceReady}
          onAskSuggestion={(question) => void sendQuestion(question)}
        />

        <ChatInput
          value={draft}
          onChange={setDraft}
          onSend={() => void sendDraft()}
          disabled={!businessConfigured}
          canSend={canSend}
          sending={sending}
          isEmpty={isEmpty}
          hint={composerHint}
        />
      </section>
    </>
  );
}
