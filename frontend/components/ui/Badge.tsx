import type { HTMLAttributes, ReactNode } from "react";
import styles from "./Badge.module.css";

export type BadgeTone = "default" | "success" | "warning" | "danger" | "info";

export type BadgeProps = {
  tone?: BadgeTone;
  withDot?: boolean;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>;

export function Badge({
  tone = "default",
  withDot = true,
  className,
  children,
  ...rest
}: BadgeProps) {
  const classes = [styles.badge, styles[tone], className]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} {...rest}>
      {withDot ? <span className={styles.dot} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function documentStatusBadge(
  status: string,
): { tone: BadgeTone; label: string } {
  const value = status.trim().toLowerCase();

  switch (value) {
    case "ready":
      return { tone: "success", label: "Ready" };
    case "processing":
    case "pending":
    case "indexing":
      return { tone: "warning", label: "Processing" };
    case "failed":
    case "error":
      return { tone: "danger", label: "Failed" };
    default:
      return { tone: "default", label: status || "Unknown" };
  }
}
