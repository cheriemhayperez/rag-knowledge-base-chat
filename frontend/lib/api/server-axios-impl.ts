import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import { getApiBaseUrl } from "@/lib/config";

export type ServerAccessTokenProvider = () => Promise<string>;

export type CreateServerApiClientOptions = {
  getAccessToken: ServerAccessTokenProvider;
  baseURL?: string;
};


export function createServerApiClient(
  options: CreateServerApiClientOptions,
): AxiosInstance {
  const client = axios.create({
    baseURL: options.baseURL ?? getApiBaseUrl(),
    withCredentials: false,
    headers: {
      Accept: "application/json",
    },
  });

  client.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    const token = await options.getAccessToken();
    // Preserve caller headers (e.g. Content-Type).
    config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  return client;
}

export type ServerApiRequestConfig = AxiosRequestConfig;
