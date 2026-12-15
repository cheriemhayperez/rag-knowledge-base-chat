"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMembership } from "@/features/auth/hooks/useMembership";
import { listDocuments } from "@/features/documents/api/documents";
import {
  documentListCacheIsFresh,
  readDocumentListCache,
  writeDocumentListCache,
} from "@/features/documents/document-cache";
import { toDocumentListItem } from "@/features/documents/map-document";
import type {
  DocumentListItem,
  ListDocumentsResult,
} from "@/features/documents/types/documents";
import { ApiError } from "@/lib/api/errors";

function itemsFromList(result: ListDocumentsResult): DocumentListItem[] {
  return result.documents.map((doc) =>
    toDocumentListItem({
      documentId: doc.documentId,
      filename: doc.filename,
      status: doc.status,
      chunkCount: doc.chunkCount,
      createdAt: doc.createdAt,
    }),
  );
}

export function useDocuments() {
  const { selected, loading: membershipLoading } = useMembership();
  const businessId = selected?.businessId ?? "";
  const businessConfigured = businessId.length > 0;
  const cached = businessId ? readDocumentListCache(businessId) : null;

  const [documents, setDocumentsState] = useState<DocumentListItem[]>(
    cached ?? [],
  );
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setDocuments = useCallback(
    (
      next:
        | DocumentListItem[]
        | ((current: DocumentListItem[]) => DocumentListItem[]),
    ) => {
      setDocumentsState((current) => {
        const resolved = typeof next === "function" ? next(current) : next;
        if (businessId) {
          writeDocumentListCache(businessId, resolved);
        }
        return resolved;
      });
    },
    [businessId],
  );

  const fetchList = useCallback(
    async (signal?: AbortSignal, background = false) => {
      if (!businessConfigured || membershipLoading) {
        if (!membershipLoading) {
          setDocumentsState([]);
          setLoading(false);
          setLoaded(true);
          setError(null);
        }
        return;
      }

      if (!background) {
        setLoading(true);
        setError(null);
      }

      try {
        const result = await listDocuments({ signal });
        if (!mountedRef.current || signal?.aborted) {
          return;
        }
        const items = itemsFromList(result);
        writeDocumentListCache(businessId, items);
        setDocumentsState(items);
        setError(null);
      } catch (err) {
        if (!mountedRef.current || signal?.aborted) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!background) {
          setDocumentsState([]);
        }
        if (err instanceof ApiError || err instanceof Error) {
          setError(err.message);
        } else {
          setError("Failed to load documents.");
        }
      } finally {
        if (mountedRef.current && !signal?.aborted) {
          setLoading(false);
          setLoaded(true);
        }
      }
    },
    [businessConfigured, businessId, membershipLoading],
  );

  const reload = useCallback(async () => {
    await fetchList(undefined, false);
  }, [fetchList]);

  useEffect(() => {
    if (membershipLoading) {
      return;
    }

    const controller = new AbortController();
    const hasCache = Boolean(businessId && readDocumentListCache(businessId));
    const fresh = businessId ? documentListCacheIsFresh(businessId) : false;
    void fetchList(controller.signal, hasCache || fresh);

    return () => {
      controller.abort();
    };
  }, [businessConfigured, businessId, membershipLoading, fetchList]);

  function dismissError() {
    setError(null);
  }

  const readyCount = documents.filter(
    (doc) => doc.status.trim().toLowerCase() === "ready",
  ).length;

  return {
    documents,
    setDocuments,
    loading: membershipLoading || (loading && !cached),
    loaded: !membershipLoading && loaded,
    error,
    dismissError,
    businessId,
    businessConfigured,
    readyCount,
    reload,
  };
}
