"use client";

import { useEffect, useRef, useState } from "react";
import { uploadDocument } from "@/features/documents/api/documents";
import {
  API_ERROR_DISMISS_MS,
  SUCCESS_DISMISS_MS,
} from "@/features/documents/constants";
import { useDocuments } from "@/features/documents/hooks/useDocuments";
import { toDocumentListItem } from "@/features/documents/map-document";
import { ApiError } from "@/lib/api/errors";

export function useDocumentUpload() {
  const {
    documents,
    setDocuments,
    loading: loadingList,
    error: listError,
    dismissError: dismissListError,
    businessConfigured,
  } = useDocuments();

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const uploadingRef = useRef(false);
  const mountedRef = useRef(true);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, []);

  function clearDismissTimer() {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }

  function scheduleDismiss(kind: "success" | "error", delayMs: number) {
    clearDismissTimer();
    dismissTimerRef.current = setTimeout(() => {
      dismissTimerRef.current = null;
      if (!mountedRef.current) {
        return;
      }
      switch (kind) {
        case "success":
          setSuccess(null);
          break;
        case "error":
          setUploadError(null);
          break;
      }
    }, delayMs);
  }

  function dismissSuccess() {
    clearDismissTimer();
    setSuccess(null);
  }

  function dismissError() {
    clearDismissTimer();
    setUploadError(null);
    dismissListError();
  }

  async function upload(file: File) {
    if (uploadingRef.current) {
      return;
    }

    uploadingRef.current = true;
    setUploading(true);
    clearDismissTimer();
    setUploadError(null);
    setSuccess(null);
    dismissListError();
    setActiveFileName(file.name);

    try {
      const result = await uploadDocument(file);
      const item = toDocumentListItem({
        documentId: result.documentId,
        filename: result.filename,
        status: result.status,
        chunkCount: result.chunkCount,
        uploadedAt: new Date().toISOString(),
      });

      if (!mountedRef.current) {
        return;
      }

      setDocuments((current) => [
        item,
        ...current.filter((doc) => doc.documentId !== item.documentId),
      ]);
      setSuccess(
        `Uploaded “${result.filename}” successfully (${result.chunkCount} chunks).`,
      );
      scheduleDismiss("success", SUCCESS_DISMISS_MS);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      if (err instanceof ApiError || err instanceof Error) {
        setUploadError(err.message);
      } else {
        setUploadError("Failed to upload document.");
      }
      scheduleDismiss("error", API_ERROR_DISMISS_MS);
    } finally {
      uploadingRef.current = false;
      if (mountedRef.current) {
        setUploading(false);
        setActiveFileName(null);
      }
    }
  }

  const error = uploadError ?? listError;

  return {
    documents,
    loadingList,
    uploading,
    error,
    listError,
    uploadError,
    success,
    activeFileName,
    businessConfigured,
    upload,
    dismissSuccess,
    dismissError,
  };
}
