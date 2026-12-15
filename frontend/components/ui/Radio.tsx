"use client";

import {
  forwardRef,
  type ChangeEventHandler,
  type FocusEventHandler,
  type ReactNode,
} from "react";
import fieldStyles from "./Input.module.css";
import styles from "./Radio.module.css";

export type RadioOption = {
  value: string;
  label: string;
};

export type RadioProps = {
  id?: string;
  name: string;
  value: string;
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
};

export type RadioGroupProps = {
  legend?: ReactNode;
  name: string;
  options: ReadonlyArray<RadioOption | string>;
  value?: string;
  defaultValue?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  error?: ReactNode;
  disabled?: boolean;
  columns?: 2 | 3;
  className?: string;
  "data-testid"?: string;
};

function toOption(option: RadioOption | string): RadioOption {
  return typeof option === "string" ? { value: option, label: option } : option;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  {
    id,
    name,
    value,
    label,
    checked,
    defaultChecked,
    disabled,
    onChange,
    onBlur,
  },
  ref,
) {
  return (
    <label className={styles.card} htmlFor={id}>
      <input
        id={id}
        ref={ref}
        className={styles.input}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        onChange={onChange}
        onBlur={onBlur}
      />
      <span className={styles.dot} aria-hidden="true" />
      <span className={styles.labelText}>{label}</span>
    </label>
  );
});

export const RadioGroup = forwardRef<HTMLInputElement, RadioGroupProps>(
  function RadioGroup(
    {
      legend,
      name,
      options,
      value,
      defaultValue,
      onChange,
      onBlur,
      error,
      disabled,
      columns = 2,
      className,
      "data-testid": testId,
    },
    ref,
  ) {
    const items = options.map(toOption);
    const errorId = `${name}-error`;

    return (
      <fieldset
        className={`${styles.fieldset}${className ? ` ${className}` : ""}`}
        disabled={disabled}
        data-testid={testId}
      >
        {legend ? <legend className={styles.legend}>{legend}</legend> : null}
        <div
          className={`${styles.grid} ${
            columns === 3 ? styles.columns3 : styles.columns2
          }`}
          role="radiogroup"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        >
          {items.map((option, index) => {
            const checked =
              value === undefined ? undefined : value === option.value;
            return (
              <Radio
                key={option.value}
                id={`${name}-${index}`}
                name={name}
                value={option.value}
                label={option.label}
                checked={checked}
                defaultChecked={
                  value === undefined
                    ? defaultValue === option.value
                    : undefined
                }
                disabled={disabled}
                onChange={onChange}
                onBlur={onBlur}
                ref={index === 0 ? ref : undefined}
              />
            );
          })}
        </div>
        {error ? (
          <p id={errorId} className={fieldStyles.error} role="alert">
            {error}
          </p>
        ) : null}
      </fieldset>
    );
  },
);
