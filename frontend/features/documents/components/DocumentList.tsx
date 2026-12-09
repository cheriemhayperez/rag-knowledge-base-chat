import { DocIcon } from "@/components/icons";
import {
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { DOCUMENTS_COPY } from "@/features/documents/constants";
import type { DocumentListItem } from "@/features/documents/types/documents";
import { DocumentRow } from "./DocumentRow";
import styles from "./DocumentList.module.css";

type DocumentListProps = {
  documents: DocumentListItem[];
  uploading: boolean;
  loading?: boolean;
  error?: string | null;
};

function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <Table aria-hidden="true">
      <TableHead>
        <TableRow>
          <TableHeader>Name</TableHeader>
          <TableHeader>Uploaded</TableHeader>
          <TableHeader>Status</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {Array.from({ length: count }, (_, index) => (
          <TableRow key={index} className={styles.skeletonRow}>
            <TableCell className={styles.nameCell}>
              <span className={`${styles.bone} ${styles.boneIcon}`} />
              <span className={styles.nameBlock}>
                <span className={`${styles.bone} ${styles.boneTitle}`} />
                <span className={`${styles.bone} ${styles.boneMeta}`} />
              </span>
            </TableCell>
            <TableCell>
              <span className={`${styles.bone} ${styles.boneDate}`} />
            </TableCell>
            <TableCell>
              <span className={`${styles.bone} ${styles.boneStatus}`} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function DocumentList({
  documents,
  uploading,
  loading = false,
  error = null,
}: DocumentListProps) {
  return (
    <section className={styles.section} aria-labelledby="session-docs-heading">
      <div className={styles.header}>
        <div>
          <h2 id="session-docs-heading" className={styles.title}>
            Your documents
          </h2>
          <p className={styles.subtitle}>
            Ready PDFs for this business, loaded from the server. The list stays
            available after navigation and refresh.
          </p>
        </div>
        <p className={styles.count} aria-live="polite">
          {loading ? (
            <span className={styles.loadingInline}>
              <Spinner size="sm" label="" />
              Loading…
            </span>
          ) : (
            <>
              {documents.length}{" "}
              {documents.length === 1 ? "document" : "documents"}
            </>
          )}
        </p>
      </div>

      {loading ? (
        <div className={styles.loadingPanel} role="status" aria-live="polite">
          <p className={styles.srOnly}>Loading documents…</p>
          <SkeletonRows />
        </div>
      ) : null}

      {!loading && error ? (
        <div className={styles.empty} role="alert">
          <p className={styles.emptyTitle}>{DOCUMENTS_COPY.loadErrorTitle}</p>
          <p className={styles.emptyText}>{error}</p>
        </div>
      ) : null}

      {!loading && !error && uploading ? (
        <p className={styles.banner} role="status" aria-live="polite">
          {DOCUMENTS_COPY.uploadingBanner}
        </p>
      ) : null}

      {!loading && !error && documents.length === 0 && !uploading ? (
        <div className={styles.empty} role="status">
          <div className={styles.emptyIcon} aria-hidden="true">
            <DocIcon size={20} />
          </div>
          <p className={styles.emptyTitle}>{DOCUMENTS_COPY.emptyTitle}</p>
          <p className={styles.emptyText}>{DOCUMENTS_COPY.emptyText}</p>
        </div>
      ) : null}

      {!loading && !error && documents.length > 0 ? (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeader>Name</TableHeader>
              <TableHeader>Uploaded</TableHeader>
              <TableHeader>Status</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {documents.map((document) => (
              <DocumentRow key={document.documentId} document={document} />
            ))}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
}
