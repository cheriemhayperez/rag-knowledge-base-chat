"use client";

import { Notice } from "@/components/ui";
import { DocumentList } from "@/features/documents/components/DocumentList";
import { UploadZone } from "@/features/documents/components/UploadZone";
import { useDocumentUpload } from "@/features/documents/hooks/useDocumentUpload";

export function DocumentsPageContent() {
  const {
    documents,
    loadingList,
    uploading,
    error,
    listError,
    success,
    activeFileName,
    businessConfigured,
    upload,
    dismissSuccess,
    dismissError,
  } = useDocumentUpload();

  return (
    <>
      {!businessConfigured ? (
        <Notice variant="info">
          No company membership yet. Sign in with an invited account.
        </Notice>
      ) : null}

      <UploadZone
        disabled={!businessConfigured}
        uploading={uploading}
        activeFileName={activeFileName}
        onFileSelected={upload}
      />

      {error ? (
        <Notice variant="error" onDismiss={dismissError}>
          {error}
        </Notice>
      ) : null}

      {success ? (
        <Notice variant="success" onDismiss={dismissSuccess}>
          {success}
        </Notice>
      ) : null}

      <DocumentList
        documents={documents}
        uploading={uploading}
        loading={loadingList}
        error={listError}
      />
    </>
  );
}
