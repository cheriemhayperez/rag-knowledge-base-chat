import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import styles from "./Input.module.css";

export type InputSize = "sm" | "md" | "lg";
export type InputVariant = "default" | "bare";

type FieldChrome = {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: InputSize;
  variant?: InputVariant;
};

function fieldClassName({
  size,
  variant,
  className,
  multiline = false,
}: {
  size: InputSize;
  variant: InputVariant;
  className?: string;
  multiline?: boolean;
}): string {
  return [
    styles.control,
    variant === "bare" ? styles.bare : styles[size],
    multiline && variant !== "bare" ? styles.textarea : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

function FieldShell({
  id,
  label,
  hint,
  error,
  variant,
  children,
}: {
  id?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  variant: InputVariant;
  children: ReactNode;
}) {
  if (variant === "bare" && !label && !hint && !error) {
    return children;
  }

  return (
    <div className={styles.field}>
      {label ? (
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p
          id={id ? `${id}-error` : undefined}
          className={styles.error}
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {!error && hint ? (
        <p id={id ? `${id}-hint` : undefined} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export type InputProps = FieldChrome &
  Omit<InputHTMLAttributes<HTMLInputElement>, "size">;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    size = "md",
    variant = "default",
    className,
    id,
    disabled,
    ...rest
  },
  ref,
) {
  const describedBy = [
    error && id ? `${id}-error` : null,
    hint && !error && id ? `${id}-hint` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      variant={variant}
    >
      <input
        {...rest}
        ref={ref}
        id={id}
        className={fieldClassName({ size, variant, className })}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
    </FieldShell>
  );
});

export type TextareaProps = FieldChrome &
  TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      label,
      hint,
      error,
      size = "md",
      variant = "default",
      className,
      id,
      disabled,
      rows = 3,
      ...rest
    },
    ref,
  ) {
    const describedBy = [
      error && id ? `${id}-error` : null,
      hint && !error && id ? `${id}-hint` : null,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <FieldShell
        id={id}
        label={label}
        hint={hint}
        error={error}
        variant={variant}
      >
        <textarea
          {...rest}
          ref={ref}
          id={id}
          rows={rows}
          className={fieldClassName({
            size,
            variant,
            className,
            multiline: true,
          })}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
      </FieldShell>
    );
  },
);
