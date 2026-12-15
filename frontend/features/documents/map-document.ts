import type { DocumentListItem } from "@/features/documents/types/documents";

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
