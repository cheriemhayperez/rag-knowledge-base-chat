import {
  Badge,
  documentStatusBadge,
  TableCell,
  TableRow,
} from "@/components/ui";
import { PdfFileIcon } from "@/components/icons";
import type { DocumentListItem } from "@/features/documents/types/documents";
import { formatUploadedAt } from "@/utils/format";
import styles from "./DocumentRow.module.css";

export function DocumentRow({ document }: { document: DocumentListItem }) {
  const status = documentStatusBadge(document.status);

  return (
    <TableRow>
      <TableCell className={styles.nameCell}>
        <span className={styles.fileBadge} aria-hidden="true">
          <PdfFileIcon size={28} />
        </span>
        <div className={styles.nameBlock}>
          <p className={styles.filename}>{document.filename}</p>
          <p className={styles.meta}>
            <span className={styles.mono}>{document.chunkCount}</span> chunks
            indexed
          </p>
        </div>
      </TableCell>
      <TableCell className={styles.dateCell}>
        <time dateTime={document.uploadedAt} className={styles.mono}>
          {formatUploadedAt(document.uploadedAt)}
        </time>
      </TableCell>
      <TableCell>
        <Badge tone={status.tone}>{status.label}</Badge>
      </TableCell>
    </TableRow>
  );
}
