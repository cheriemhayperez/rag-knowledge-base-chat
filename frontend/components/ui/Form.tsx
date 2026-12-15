"use client";

import type { FormHTMLAttributes, ReactNode } from "react";
import { Notice } from "./Notice";

export type FormProps = {
  error?: ReactNode;
  children?: ReactNode;
} & Omit<FormHTMLAttributes<HTMLFormElement>, "children">;

export function Form({
  error,
  children,
  noValidate = true,
  className,
  ...rest
}: FormProps) {
  return (
    <form noValidate={noValidate} className={className} {...rest}>
      {error ? (
        <Notice variant="error" role="alert">
          {error}
        </Notice>
      ) : null}
      {children}
    </form>
  );
}
