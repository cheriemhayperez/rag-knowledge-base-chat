import { getApiBaseUrl } from "@/lib/config";

export function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`;
}
