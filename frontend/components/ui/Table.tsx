import type {
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";
import styles from "./Table.module.css";

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  wrapClassName?: string;
  minWidth?: number | string;
};

export function Table({
  className,
  wrapClassName,
  minWidth = 560,
  style,
  children,
  ...rest
}: TableProps) {
  const resolvedMinWidth =
    typeof minWidth === "number" ? `${minWidth}px` : minWidth;

  return (
    <div className={cx(styles.wrap, wrapClassName)}>
      <table
        {...rest}
        className={cx(styles.table, className)}
        style={{
          ["--table-min-width" as string]: resolvedMinWidth,
          ...style,
        }}
      >
        {children}
      </table>
    </div>
  );
}

export function TableHead({
  className,
  ...rest
}: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={className} {...rest} />;
}

export function TableBody({
  className,
  ...rest
}: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...rest} />;
}

export function TableRow({
  className,
  ...rest
}: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={className} {...rest} />;
}

export function TableHeader({
  className,
  scope = "col",
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th scope={scope} className={cx(styles.headCell, className)} {...rest} />
  );
}

export function TableCell({
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cx(styles.cell, className)} {...rest} />;
}
