import { pool } from "../config/database.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ListDocumentsError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ListDocumentsError";
    this.statusCode = statusCode;
  }
}

export type ListDocumentsInput = {
  /** Temporary testing selector — not authorization. Must exist in businesses. */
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

function assertUuid(value: string, label: string): string {
  const trimmed = value.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new ListDocumentsError(`${label} must be a valid UUID`, 400);
  }
  return trimmed;
}

type DocumentRow = {
  documentId: string;
  businessId: string;
  filename: string;
  fileType: string;
  status: string;
  chunkCount: string | number;
  createdAt: Date | string;
};

/**
 * List ready documents for one business (newest first).
 * Never returns rows for another business_id.
 */
export async function listDocuments(
  input: ListDocumentsInput,
): Promise<ListDocumentsResult> {
  const businessId = assertUuid(input.businessId, "businessId");

  const businessResult = await pool.query<{ id: string }>(
    "SELECT id FROM businesses WHERE id = $1",
    [businessId],
  );
  if ((businessResult.rowCount ?? 0) === 0) {
    throw new ListDocumentsError("Business not found", 404);
  }

  const result = await pool.query<DocumentRow>(
    `SELECT
       d.id AS "documentId",
       d.business_id AS "businessId",
       d.filename AS "filename",
       d.file_type AS "fileType",
       d.status AS "status",
       COUNT(c.id)::int AS "chunkCount",
       d.created_at AS "createdAt"
     FROM documents d
     LEFT JOIN document_chunks c
       ON c.document_id = d.id
      AND c.business_id = d.business_id
     WHERE d.business_id = $1::uuid
       AND d.status = 'ready'
     GROUP BY d.id
     ORDER BY d.created_at DESC`,
    [businessId],
  );

  const documents: ListedDocument[] = result.rows.map((row) => ({
    documentId: row.documentId,
    businessId: row.businessId,
    filename: row.filename,
    fileType: row.fileType,
    status: row.status,
    chunkCount: Number(row.chunkCount),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  }));

  return { businessId, documents };
}
