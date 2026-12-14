import "server-only";

import type { AxiosInstance } from "axios";
import { auth0 } from "@/lib/auth0";
import {
  createServerApiClient as createServerApiClientImpl,
  type CreateServerApiClientOptions as ImplOptions,
  type ServerAccessTokenProvider,
} from "@/lib/api/server-axios-impl";

export type { ServerAccessTokenProvider };
export type CreateServerApiClientOptions = {
  getAccessToken?: ServerAccessTokenProvider;
  baseURL?: string;
};

export async function getServerAccessToken(): Promise<string> {
  const tokenResult = await auth0.getAccessToken();
  const token =
    typeof tokenResult?.token === "string" ? tokenResult.token.trim() : "";
  if (!token) {
    throw new Error("Auth0 access token is unavailable for this session");
  }
  return token;
}

export function createServerApiClient(
  options: CreateServerApiClientOptions = {},
): AxiosInstance {
  const implOptions: ImplOptions = {
    getAccessToken: options.getAccessToken ?? getServerAccessToken,
    baseURL: options.baseURL,
  };
  return createServerApiClientImpl(implOptions);
}

export const serverApi: AxiosInstance = createServerApiClient();
