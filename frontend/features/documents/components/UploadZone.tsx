"use client";

import { useId } from "react";
import { UploadIcon } from "@/components/icons";
import { Notice, Spinner } from "@/components/ui";
import { DOCUMENTS_COPY } from "@/features/documents/constants";
import { useUploadZone } from "@/features/documents/hooks/useUploadZone";
import { formatFileSize } from "@/utils/format";
import type { UploadZoneProps } from "@/features/documents/types/documents";
import { PDF_ACCEPT } from "@/utils/validation";
import styles from "./UploadZone.module.css";

export function UploadZone({
  disabled = false,
  uploading = false,
  activeFileName = null,
  onFileSelected,
}: UploadZoneProps) {
  const inputId = useId();
  const {
    isDragging,
    setIsDragging,
    validationError,
    selectedPreview,
    isInteractive,
    clearValidationError,
    acceptFile,
  } = useUploadZone({ disabled, uploading, onFileSelected });

  return (
    <section className={styles.section} aria-labelledby={`${inputId}-title`}>
      <div className={styles.header}>
        <h2 id={`${inputId}-title`} className={styles.title}>
          Upload PDF
        </h2>
        <p className={styles.subtitle}>
          Drag and drop your PDF here, or browse your files.
        </p>
      </div>

      <div
        className={[
          styles.dropzone,
          isDragging ? styles.dragging : "",
          uploading ? styles.uploading : "",
          !isInteractive ? styles.disabled : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onDragEnter={(event) => {
          event.preventDefault();
          if (isInteractive) {
            setIsDragging(true);
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          acceptFile(event.dataTransfer.files?.[0]);
        }}
      >
        <div className={styles.icon} aria-hidden="true">
          {uploading ? <Spinner size="md" label="" /> : <UploadIcon />}
        </div>

        <p className={styles.dropTitle}>
          {uploading
            ? DOCUMENTS_COPY.uploadingTitle
            : DOCUMENTS_COPY.dropTitle}
        </p>
        <p id={`${inputId}-hint`} className={styles.dropHint}>
          {uploading && (activeFileName || selectedPreview?.name)
            ? activeFileName || selectedPreview?.name
            : DOCUMENTS_COPY.dropHint}
        </p>

        <label
          className={styles.browseButton}
          htmlFor={inputId}
          aria-disabled={!isInteractive}
        >
          {uploading
            ? DOCUMENTS_COPY.browsingBusyLabel
            : DOCUMENTS_COPY.browseLabel}
        </label>
        <input
          id={inputId}
          className={styles.fileInput}
          type="file"
          accept={PDF_ACCEPT}
          disabled={!isInteractive}
          aria-describedby={`${inputId}-hint`}
          onChange={(event) => {
            acceptFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      {selectedPreview && !uploading ? (
        <p className={styles.selection} role="status">
          Selected{" "}
          <span className={styles.selectionName}>{selectedPreview.name}</span>
          <span className={styles.selectionMeta}>
            {" "}
            · {formatFileSize(selectedPreview.size)}
          </span>
        </p>
      ) : null}

      {validationError ? (
        <Notice variant="error" onDismiss={clearValidationError}>
          {validationError}
        </Notice>
      ) : null}
    </section>
  );
}
