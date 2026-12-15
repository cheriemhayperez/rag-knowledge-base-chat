import type { DocumentListItem } from "@/features/documents/types/documents";

const DOCUMENT_LIST_TTL_MS = 20_000;

type DocumentListCache = {
  businessId: string;
  documents: DocumentListItem[];
  fetchedAt: number;
};

let cache: DocumentListCache | null = null;

export function readDocumentListCache(
  businessId: string,
): DocumentListItem[] | null {
  if (!cache || cache.businessId !== businessId) {
    return null;
  }
  return cache.documents;
}

export function documentListCacheIsFresh(businessId: string): boolean {
  if (!cache || cache.businessId !== businessId) {
    return false;
  }
  return Date.now() - cache.fetchedAt < DOCUMENT_LIST_TTL_MS;
}

export function writeDocumentListCache(
  businessId: string,
  documents: DocumentListItem[],
): void {
  cache = {
    businessId,
    documents,
    fetchedAt: Date.now(),
  };
}

export function clearDocumentListCache(): void {
  cache = null;
}
