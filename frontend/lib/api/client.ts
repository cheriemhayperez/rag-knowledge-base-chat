import { ApiError, readErrorMessage } from "@/lib/api/errors";

export type FetchJsonOptions = {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
  errorFallback: string;
  invalidFallback: string;
};

export async function fetchJson<T>(
  url: string,
  options: FetchJsonOptions,
  guard: (body: unknown) => body is T,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method,
      headers: options.headers,
      body: options.body,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "Unable to reach the API. Check that the backend is running and try again.",
      0,
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new ApiError(
      readErrorMessage(body, options.errorFallback),
      response.status,
    );
  }

  if (!guard(body)) {
    throw new ApiError(options.invalidFallback, 500);
  }

  return body;
}
