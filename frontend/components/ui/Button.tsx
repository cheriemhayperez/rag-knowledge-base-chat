import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Spinner } from "./Spinner";
import styles from "./Button.module.css";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";

export type ButtonSize = "xs" | "sm" | "md" | "lg";

export type ButtonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconOnly?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      loading = false,
      iconOnly = false,
      disabled = false,
      type = "button",
      leadingIcon,
      trailingIcon,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const isDisabled = disabled || loading;
    const classes = [
      styles.button,
      styles[variant],
      styles[size],
      iconOnly ? styles.iconOnly : "",
      className,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <button
        {...rest}
        ref={ref}
        type={type}
        className={classes}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        aria-disabled={isDisabled || undefined}
      >
        {loading ? (
          <span className={styles.busyLabel}>
            <Spinner size="sm" label="" />
            {children ? <span>{children}</span> : null}
          </span>
        ) : (
          <span className={styles.label}>
            {leadingIcon ? (
              <span className={styles.icon} aria-hidden="true">
                {leadingIcon}
              </span>
            ) : null}
            {children ? <span>{children}</span> : null}
            {trailingIcon ? (
              <span className={styles.icon} aria-hidden="true">
                {trailingIcon}
              </span>
            ) : null}
          </span>
        )}
      </button>
    );
  },
);
