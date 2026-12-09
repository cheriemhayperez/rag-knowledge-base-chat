export const VALIDATION_DISMISS_MS = 5000;
export const SUCCESS_DISMISS_MS = 4000;
export const API_ERROR_DISMISS_MS = 6000;

export const DOCUMENTS_COPY = {
  emptyTitle: "No documents yet",
  emptyText:
    "Upload a PDF above. Indexed files appear here with filename, time, chunk count, and ready status.",
  loadErrorTitle: "Couldn’t load documents",
  uploadingBanner: "Uploading and indexing PDF…",
  dropTitle: "Drop your PDF here",
  dropHint: "PDF only · Max 10 MB · Selectable text recommended",
  uploadingTitle: "Uploading and indexing…",
  browseLabel: "Browse files",
  browsingBusyLabel: "Uploading…",
} as const;
