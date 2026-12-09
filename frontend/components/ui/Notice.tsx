import type { ReactNode } from "react";
import { CloseIcon } from "@/components/icons";
import { Button } from "./Button";
import styles from "./Notice.module.css";

export type NoticeVariant = "success" | "error" | "warning" | "info";

type NoticeProps = {
  variant: NoticeVariant;
  children: ReactNode;
  onDismiss?: () => void;
  role?: "status" | "alert";
  className?: string;
};

export function Notice({
  variant,
  children,
  onDismiss,
  role = variant === "error" || variant === "warning" ? "alert" : "status",
  className,
}: NoticeProps) {
  const classes = [styles.notice, styles[variant], className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} role={role}>
      <p className={styles.message}>{children}</p>
      {onDismiss ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          iconOnly
          className={styles.dismiss}
          onClick={onDismiss}
          aria-label="Dismiss notification"
          leadingIcon={<CloseIcon size={14} />}
        />
      ) : null}
    </div>
  );
}
