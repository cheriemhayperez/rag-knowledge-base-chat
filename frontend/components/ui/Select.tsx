"use client";

import {
  Children,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
} from "react";
import { CheckIcon, ChevronIcon } from "@/components/icons";
import fieldStyles from "./Input.module.css";
import styles from "./Select.module.css";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type SelectProps = {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: "sm" | "md" | "lg";
  options?: SelectOption[];
  children?: ReactNode;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "children">;

function optionsFromChildren(children: ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(child)) {
      return;
    }
    if (child.type !== "option") {
      return;
    }
    const value = child.props.value == null ? "" : String(child.props.value);
    const label =
      typeof child.props.children === "string" ||
      typeof child.props.children === "number"
        ? String(child.props.children)
        : value;
    options.push({
      value,
      label,
      disabled: Boolean(child.props.disabled),
    });
  });
  return options;
}

function mergeRefs<T>(...refs: Array<Ref<T> | undefined>) {
  return (node: T) => {
    for (const ref of refs) {
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    }
  };
}

function fieldClassName(size: "sm" | "md" | "lg", className?: string): string {
  return [fieldStyles.control, fieldStyles[size], styles.trigger, className]
    .filter(Boolean)
    .join(" ");
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      label,
      hint,
      error,
      size = "md",
      options,
      children,
      className,
      id,
      disabled,
      value,
      defaultValue,
      onChange,
      onBlur,
      name,
      ...rest
    },
    forwardedRef,
  ) {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const listboxId = `${selectId}-listbox`;
    const nativeRef = useRef<HTMLSelectElement | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const [uncontrolled, setUncontrolled] = useState(
      defaultValue == null ? "" : String(defaultValue),
    );

    const parsedOptions = useMemo(
      () => (options && options.length > 0 ? options : optionsFromChildren(children)),
      [options, children],
    );

    const currentValue = value == null ? uncontrolled : String(value);
    const selected = parsedOptions.find((option) => option.value === currentValue);
    const selectedLabel = selected?.label ?? "Select";

    useEffect(() => {
      if (!open) {
        return;
      }

      function onPointerDown(event: MouseEvent) {
        const target = event.target;
        if (!(target instanceof Node)) {
          return;
        }
        if (!rootRef.current?.contains(target)) {
          setOpen(false);
        }
      }

      function onKeyDown(event: globalThis.KeyboardEvent) {
        if (event.key === "Escape") {
          setOpen(false);
        }
      }

      document.addEventListener("mousedown", onPointerDown);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("mousedown", onPointerDown);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [open]);

    function commit(next: string) {
      if (value == null) {
        setUncontrolled(next);
      }
      const select = nativeRef.current;
      if (select) {
        select.value = next;
      }
      onChange?.({
        target: { name: name ?? select?.name, value: next },
        currentTarget: { name: name ?? select?.name, value: next },
      } as Parameters<NonNullable<typeof onChange>>[0]);
      setOpen(false);
    }

    function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
      if (disabled) {
        return;
      }
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setOpen(true);
      }
    }

    const describedBy = [
      error && selectId ? `${selectId}-error` : null,
      hint && !error && selectId ? `${selectId}-hint` : null,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div className={fieldStyles.field} ref={rootRef}>
        {label ? (
          <label className={fieldStyles.label} htmlFor={selectId}>
            {label}
          </label>
        ) : null}

        <div className={styles.controlWrap}>
          <select
            {...rest}
            ref={mergeRefs(forwardedRef, nativeRef)}
            id={selectId}
            className={styles.native}
            name={name}
            disabled={disabled}
            {...(value !== undefined ? { value } : { defaultValue })}
            aria-hidden="true"
            tabIndex={-1}
            onChange={onChange}
            onBlur={onBlur}
          >
            {parsedOptions.map((option) => (
              <option
                key={`${option.value}-${option.label}`}
                value={option.value}
                disabled={option.disabled}
              >
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={fieldClassName(size, className)}
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy || undefined}
            aria-label={typeof label === "string" ? label : selectedLabel}
            onClick={() => {
              if (!disabled) {
                setOpen((current) => !current);
              }
            }}
            onKeyDown={onTriggerKeyDown}
          >
            <span
              className={`${styles.value} ${
                currentValue ? "" : styles.placeholder
              }`}
            >
              {selectedLabel}
            </span>
            <ChevronIcon
              className={styles.chevron}
              direction={open ? "up" : "down"}
              size={16}
            />
          </button>

          {open ? (
            <ul
              id={listboxId}
              className={styles.menu}
              role="listbox"
              aria-labelledby={selectId}
            >
              {parsedOptions.map((option) => {
                const isSelected = option.value === currentValue;
                return (
                  <li key={`${option.value}-${option.label}`} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={option.disabled}
                      className={`${styles.option} ${
                        isSelected ? styles.optionSelected : ""
                      }`}
                      onClick={() => {
                        if (!option.disabled) {
                          commit(option.value);
                        }
                      }}
                    >
                      <span className={styles.optionCheck} aria-hidden="true">
                        {isSelected ? <CheckIcon /> : null}
                      </span>
                      {option.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {error ? (
          <p id={`${selectId}-error`} className={fieldStyles.error} role="alert">
            {error}
          </p>
        ) : null}
        {!error && hint ? (
          <p id={`${selectId}-hint`} className={fieldStyles.hint}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
