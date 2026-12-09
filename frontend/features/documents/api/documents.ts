import { fetchJson } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { getApiBaseUrl, getBusinessId } from "@/lib/config";
import type {
  ListDocumentsResult,
  UploadDocumentResult,
} from "@/features/documents/types/documents";

function requireBusinessId(): string {
  const businessId = getBusinessId();
  if (!businessId) {
    throw new ApiError(
      "NEXT_PUBLIC_BUSINESS_ID is not configured. Add a businesses.id UUID to frontend/.env.local.",
      400,
    );
  }
  return businessId;
}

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

export async function listDocuments(
  signal?: AbortSignal,
): Promise<ListDocumentsResult> {
  const businessId = requireBusinessId();
  const url = new URL(`${getApiBaseUrl()}/api/documents`);
  url.searchParams.set("businessId", businessId);

  return fetchJson(
    url.toString(),
    {
      signal,
      errorFallback: "Failed to list documents",
      invalidFallback: "Unexpected document list response from the server.",
    },
    isListDocumentsResult,
  );
}

export async function uploadDocument(
  file: File,
  signal?: AbortSignal,
): Promise<UploadDocumentResult> {
  const businessId = requireBusinessId();
  const formData = new FormData();
  formData.append("businessId", businessId);
  formData.append("file", file);

  return fetchJson(
    `${getApiBaseUrl()}/api/documents/upload`,
    {
      method: "POST",
      body: formData,
      signal,
      errorFallback: "Failed to upload document",
      invalidFallback: "Unexpected upload response from the server.",
    },
    isUploadDocumentResult,
  );
}
