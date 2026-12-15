import { MAX_PDF_BYTES } from "@/lib/config";

export const PDF_ACCEPT = "application/pdf,.pdf";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function isPdfFile(file: File): boolean {
  const byMime = file.type === "application/pdf";
  const byName = file.name.toLowerCase().endsWith(".pdf");
  return byMime || byName;
}

export function validatePdfFile(file: File): string | null {
  if (!isPdfFile(file)) {
    return "Only PDF files are allowed.";
  }

  if (file.size === 0) {
    return "PDF file is empty.";
  }

  if (file.size > MAX_PDF_BYTES) {
    return "PDF exceeds the 10 MB limit.";
  }

  return null;
}
