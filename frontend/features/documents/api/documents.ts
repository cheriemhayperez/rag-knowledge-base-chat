import { fetchJson } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/config";
import type {
  ListDocumentsResult,
  UploadDocumentResult,
} from "@/features/documents/types/documents";

function isUploadDocumentResult(body: unknown): body is UploadDocumentResult {
  if (!body || typeof body !== "object") {
    return false;
  }

  const value = body as Record<string, unknown>;
  return (
    typeof value.documentId === "string" &&
    typeof value.businessId === "string" &&
    typeof value.filename === "string" &&
    typeof value.fileType === "string" &&
    value.status === "ready" &&
    typeof value.chunkCount === "number"
  );
}

function isListDocumentsResult(body: unknown): body is ListDocumentsResult {
  if (!body || typeof body !== "object") {
    return false;
  }

  const value = body as Record<string, unknown>;
  if (typeof value.businessId !== "string" || !Array.isArray(value.documents)) {
    return false;
  }

  return value.documents.every((item) => {
    if (!item || typeof item !== "object") {
      return false;
    }
    const doc = item as Record<string, unknown>;
    return (
      typeof doc.documentId === "string" &&
      typeof doc.businessId === "string" &&
      typeof doc.filename === "string" &&
      typeof doc.fileType === "string" &&
      typeof doc.status === "string" &&
      typeof doc.chunkCount === "number" &&
      typeof doc.createdAt === "string"
    );
  });
}

export async function listDocuments(options?: {
  signal?: AbortSignal;
}): Promise<ListDocumentsResult> {
  return fetchJson(
    `${getApiBaseUrl()}/api/documents`,
    {
      signal: options?.signal,
      headers: { Accept: "application/json" },
      errorFallback: "Failed to list documents",
      invalidFallback: "Unexpected document list response from the server.",
    },
    isListDocumentsResult,
  );
}

export async function uploadDocument(
  file: File,
  options?: {
    signal?: AbortSignal;
  },
): Promise<UploadDocumentResult> {
  const formData = new FormData();
  formData.append("file", file);

  return fetchJson(
    `${getApiBaseUrl()}/api/documents/upload`,
    {
      method: "POST",
      headers: { Accept: "application/json" },
      body: formData,
      signal: options?.signal,
      errorFallback: "Failed to upload document",
      invalidFallback: "Unexpected upload response from the server.",
    },
    isUploadDocumentResult,
  );
}
