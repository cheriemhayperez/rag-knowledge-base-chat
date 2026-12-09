import type { HTMLAttributes } from "react";
import styles from "./Spinner.module.css";

export type SpinnerSize = "sm" | "md" | "lg";

export type SpinnerProps = {
  size?: SpinnerSize;
  label?: string;
} & HTMLAttributes<HTMLSpanElement>;

export function Spinner({
  size = "md",
  label = "Loading",
  className,
  ...rest
}: SpinnerProps) {
  const classes = [styles.spinner, styles[size], className]
    .filter(Boolean)
    .join(" ");
  const decorative = label.length === 0;

  if (decorative) {
    return (
      <span className={classes} aria-hidden="true" {...rest} />
    );
  }

  return (
    <span className={classes} role="status" aria-live="polite" {...rest}>
      <span className={styles.srOnly}>{label}</span>
    </span>
  );
}
