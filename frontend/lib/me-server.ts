import "server-only";

import axios from "axios";
import { createServerApiClient, serverApi } from "@/lib/api/server-axios";
import {
  decideAfterLoginFromMe,
  type AfterLoginMeDecision,
} from "@/lib/auth-after-login";

type FetchMeServerOptions = {
  getAccessToken?: () => Promise<string>;
};

export async function fetchMeForAfterLogin(
  options: FetchMeServerOptions = {},
): Promise<AfterLoginMeDecision> {
  const client = options.getAccessToken
    ? createServerApiClient({ getAccessToken: options.getAccessToken })
    : serverApi;

  try {
    const response = await client.get<unknown>("/api/me", {
      validateStatus: () => true,
    });

    return decideAfterLoginFromMe({
      status: response.status,
      body: response.data,
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.message?.toLowerCase() ?? "";
      if (
        message.includes("access token") ||
        message.includes("unavailable for this session") ||
        message.includes("auth0")
      ) {
        return { kind: "unauthorized" };
      }
      if (!error.response) {
        return { kind: "unavailable" };
      }
      return decideAfterLoginFromMe({
        status: error.response.status,
        body: error.response.data,
      });
    }

    if (
      error instanceof Error &&
      /access token|auth0|unauthorized/i.test(error.message)
    ) {
      return { kind: "unauthorized" };
    }

    return { kind: "unavailable" };
  }
}
