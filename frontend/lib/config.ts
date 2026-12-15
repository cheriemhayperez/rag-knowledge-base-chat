import { getPublicApiBaseUrl } from "@/lib/env";

export function getApiBaseUrl(): string {
  return getPublicApiBaseUrl();
}

export function getBusinessId(): string {
  return process.env.NEXT_PUBLIC_BUSINESS_ID?.trim() ?? "";
}

export const APP_NAME = "KnowledgeBaseChat";
export const PUBLIC_HELP_LABEL = "Need help?";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
