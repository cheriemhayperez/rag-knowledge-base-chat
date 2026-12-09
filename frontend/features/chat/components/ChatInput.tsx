"use client";

import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { PaperclipIcon, SendIcon } from "@/components/icons";
import { Button, Textarea } from "@/components/ui";
import { CHAT_COPY } from "@/features/chat/constants";
import styles from "./Chat.module.css";

type ChatInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  canSend: boolean;
  sending: boolean;
  isEmpty: boolean;
  hint: string;
};

export function ChatInput({
  value,
  onChange,
  onSend,
  disabled = false,
  canSend,
  sending,
  isEmpty,
  hint,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) {
      return;
    }
    node.style.height = "0px";
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
  }, [value]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  }

  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) {
          onSend();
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
        <Textarea
          ref={textareaRef}
          id="chat-question"
          variant="bare"
          aria-label="Question"
          placeholder={
            isEmpty
              ? CHAT_COPY.emptyPlaceholder
              : CHAT_COPY.followUpPlaceholder
          }
          value={value}
          disabled={disabled || sending}
          rows={1}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className={styles.sendButton}
          disabled={!canSend}
          loading={sending}
          leadingIcon={!sending ? <SendIcon /> : undefined}
        >
          {sending ? CHAT_COPY.sendingLabel : CHAT_COPY.sendLabel}
        </Button>
      </div>
      <p className={styles.hint}>
        <span className={styles.hintIcon} aria-hidden="true">
          i
        </span>
        {hint}
      </p>
    </form>
  );
}
