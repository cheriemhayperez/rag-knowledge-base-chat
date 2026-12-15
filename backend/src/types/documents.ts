export type DocumentRow = {
  documentId: string;
  businessId: string;
  filename: string;
  fileType: string;
  status: string;
  chunkCount: string | number;
  createdAt: Date | string;
};

export type ListDocumentsInput = {
  businessId: string;
};

export type ListedDocument = {
  documentId: string;
  businessId: string;
  filename: string;
  fileType: string;
  status: string;
  chunkCount: number;
  createdAt: string;
};

export type ListDocumentsResult = {
  businessId: string;
  documents: ListedDocument[];
};

export type IngestDocumentInput = {
  /** Temporary testing selector — not authorization. Must exist in businesses. */
  businessId: string;
  filename: string;
  fileType: string;
  data: Buffer;
};

export type IngestDocumentResult = {
  documentId: string;
  businessId: string;
  filename: string;
  fileType: string;
  status: "ready";
  chunkCount: number;
};
