"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMembership } from "@/features/auth/hooks/useMembership";
import { listDocuments } from "@/features/documents/api/documents";
import type { DocumentListItem } from "@/features/documents/types/documents";
import { ApiError } from "@/lib/api/errors";

export function toDocumentListItem(input: {
  documentId: string;
  filename: string;
  status: string;
  chunkCount: number;
  createdAt?: string;
  uploadedAt?: string;
}): DocumentListItem {
  return {
    documentId: input.documentId,
    filename: input.filename,
    status: input.status,
    chunkCount: input.chunkCount,
    uploadedAt: input.uploadedAt ?? input.createdAt ?? new Date().toISOString(),
  };
}

export function useDocuments() {
  const { selected, loading: membershipLoading } = useMembership();
  const businessId = selected?.businessId ?? "";
  const businessConfigured = businessId.length > 0;

  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    if (!businessConfigured || membershipLoading) {
      setDocuments([]);
      setLoading(false);
      setLoaded(!membershipLoading);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await listDocuments();
      if (!mountedRef.current) {
        return;
      }
      setDocuments(
        result.documents.map((doc) =>
          toDocumentListItem({
            documentId: doc.documentId,
            filename: doc.filename,
            status: doc.status,
            chunkCount: doc.chunkCount,
            createdAt: doc.createdAt,
          }),
        ),
      );
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setDocuments([]);
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to load documents.");
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setLoaded(true);
      }
    }
  }, [businessConfigured, businessId, membershipLoading]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      if (membershipLoading) {
        return;
      }
      if (!businessConfigured) {
        if (!cancelled && mountedRef.current) {
          setDocuments([]);
          setLoading(false);
          setLoaded(true);
          setError(null);
        }
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const result = await listDocuments({
          signal: controller.signal,
        });
        if (cancelled || !mountedRef.current) {
          return;
        }
        setDocuments(
          result.documents.map((doc) =>
            toDocumentListItem({
              documentId: doc.documentId,
              filename: doc.filename,
              status: doc.status,
              chunkCount: doc.chunkCount,
              createdAt: doc.createdAt,
            }),
          ),
        );
      } catch (err) {
        if (cancelled || !mountedRef.current) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setDocuments([]);
        if (err instanceof ApiError || err instanceof Error) {
          setError(err.message);
        } else {
          setError("Failed to load documents.");
        }
      } finally {
        if (!cancelled && mountedRef.current) {
          setLoading(false);
          setLoaded(true);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [businessConfigured, businessId, membershipLoading]);

  function dismissError() {
    setError(null);
  }

  const readyCount = documents.filter(
    (doc) => doc.status.trim().toLowerCase() === "ready",
  ).length;

  return {
    documents,
    setDocuments,
    loading: membershipLoading || loading,
    loaded: !membershipLoading && loaded,
    error,
    dismissError,
    businessId,
    businessConfigured,
    readyCount,
    reload,
  };
}
