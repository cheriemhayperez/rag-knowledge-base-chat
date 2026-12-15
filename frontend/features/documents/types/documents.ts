
export type DocumentStatus = "ready" | "processing" | "failed" | string;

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
  status: DocumentStatus;
  chunkCount: number;
  uploadedAt: string;
};

export type DocumentListProps = {
  documents: DocumentListItem[];
  uploading: boolean;
  loading?: boolean;
  error?: string | null;
};

export type UploadZoneProps = {
  disabled?: boolean;
  uploading?: boolean;
  activeFileName?: string | null;
  onFileSelected: (file: File) => void;
};

export type UseUploadZoneOptions = {
  disabled: boolean;
  uploading: boolean;
  onFileSelected: (file: File) => void;
};

export type ListDocumentsResult = {
  businessId: string;
  documents: Array<{
    documentId: string;
    businessId: string;
    filename: string;
    fileType: string;
    status: DocumentStatus;
    chunkCount: number;
    createdAt: string;
  }>;
};
