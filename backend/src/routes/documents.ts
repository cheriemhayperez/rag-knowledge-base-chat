import { Router } from "express";
import multer, { MulterError } from "multer";
import { getRequestAuth } from "../middleware/authContext.js";
import {
  IngestError,
  ingestDocument,
} from "../services/ingestDocument.js";
import {
  ListDocumentsError,
  listDocuments,
} from "../services/listDocuments.js";
import { logInfo } from "../utils/logger.js";
import { MAX_PDF_UPLOAD_BYTES } from "../utils/uploadLimits.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfName = file.originalname.toLowerCase().endsWith(".pdf");
    if (!isPdfMime || !isPdfName) {
      callback(new Error("Only PDF files are allowed"));
      return;
    }
    callback(null, true);
  },
});

export const documentsRouter = Router();

/**
 * GET /api/documents
 * Lists ready documents for the authenticated membership business.
 */
documentsRouter.get("/", async (req, res) => {
  try {
    logInfo("Validating request");

    const businessId = getRequestAuth(req)?.businessId;
    if (!businessId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const result = await listDocuments({ businessId });
    logInfo("Request completed");
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof ListDocumentsError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    const message =
      error instanceof Error ? error.message : "Document list failed";
    console.error("Document list failed:", message);
    res.status(500).json({ error: "Failed to list documents" });
  }
});

/**
 * POST /api/documents/upload
 * multipart/form-data: file (PDF). Tenant from req.auth.businessId.
 */
documentsRouter.post("/upload", (req, res) => {
  upload.single("file")(req, res, async (uploadError) => {
    if (uploadError instanceof MulterError) {
      if (uploadError.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({ error: "PDF exceeds the 10 MB limit" });
        return;
      }
      res.status(400).json({ error: uploadError.message });
      return;
    }

    if (uploadError) {
      const message =
        uploadError instanceof Error ? uploadError.message : "Upload failed";
      res.status(400).json({ error: message });
      return;
    }

    try {
      logInfo("Validating request");

      const businessId = getRequestAuth(req)?.businessId;
      if (!businessId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      if (!req.file?.buffer) {
        res
          .status(400)
          .json({ error: "PDF file is required (field name: file)" });
        return;
      }

      if (req.file.buffer.length > 0) {
        const magic = req.file.buffer.subarray(0, 5).toString("latin1");
        if (magic !== "%PDF-") {
          res.status(400).json({ error: "Only PDF files are allowed" });
          return;
        }
      }

      logInfo("Processing PDF document");
      const result = await ingestDocument({
        businessId,
        filename: req.file.originalname,
        fileType: req.file.mimetype || "application/pdf",
        data: req.file.buffer,
      });

      logInfo("Request completed");
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof IngestError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }

      const message =
        error instanceof Error ? error.message : "Document upload failed";
      console.error("Document upload failed:", message);
      res.status(500).json({ error: "Failed to ingest document" });
    }
  });
});
