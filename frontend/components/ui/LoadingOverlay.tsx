import type { ReactNode } from "react";
import { Spinner } from "./Spinner";
import styles from "./LoadingOverlay.module.css";

export type LoadingOverlayProps = {
  title: string;
  message?: string;
  testId?: string;
  children?: ReactNode;
};

export function LoadingOverlay({
  title,
  message,
  testId,
  children,
}: LoadingOverlayProps) {
  return (
    <div className={styles.backdrop} data-testid={testId} role="presentation">
      <div className={styles.panel} role="status" aria-live="polite">
        <Spinner size="md" label="" />
        <p className={styles.title}>{title}</p>
        {message ? <p className={styles.message}>{message}</p> : null}
        {children}
      </div>
    </div>
  );
}
