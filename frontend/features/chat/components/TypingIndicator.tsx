import { BrainAvatar } from "@/components/icons";
import styles from "./Chat.module.css";

export function TypingIndicator() {
  return (
    <div className={`${styles.row} ${styles.rowAssistant}`}>
      <div className={styles.avatarAssistant} aria-hidden="true">
        <BrainAvatar />
      </div>
      <div className={styles.messageColumn}>
        <div
          className={`${styles.bubble} ${styles.bubbleThinking}`}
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
    </div>
  );
}
