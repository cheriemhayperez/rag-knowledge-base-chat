export type UploadDocumentResult = {
  documentId: string;
  businessId: string;
  filename: string;
  fileType: string;
  status: "ready";
  chunkCount: number;
};

export type DocumentListItem = {
  documentId: string;
  filename: string;
  status: string;
  chunkCount: number;
  uploadedAt: string;
};

export type ListDocumentsResult = {
  businessId: string;
  documents: Array<{
    documentId: string;
    businessId: string;
    filename: string;
    fileType: string;
    status: string;
    chunkCount: number;
    createdAt: string;
  }>;
};
