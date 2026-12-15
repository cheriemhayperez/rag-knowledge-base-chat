import type { CSSProperties, ReactNode } from "react";
import styles from "./PageHeader.module.css";

export type PageHeaderProps = {
  eyebrow: string;
  title: string;
  lead?: string;
  children?: ReactNode;
  maxWidth?: number;
};

export function PageHeader({
  eyebrow,
  title,
  lead,
  children,
  maxWidth,
}: PageHeaderProps) {
  return (
    <div
      className={styles.page}
      style={
        maxWidth
          ? ({ ["--page-max"]: `${maxWidth}px` } as CSSProperties)
          : undefined
      }
    >
      <header className={styles.header}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
      </header>
      {children}
    </div>
  );
}
