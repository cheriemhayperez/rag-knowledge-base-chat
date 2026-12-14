import { NextResponse } from "next/server";
import {
  resolvePostLoginDestination,
} from "@/lib/auth-after-login";
import {
  buildAuth0LoginHref,
} from "@/lib/auth-membership-notice";
import { auth0 } from "@/lib/auth0";

export const dynamic = "force-dynamic";

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function universalLoginRedirect(
  origin: string,
  appReturnTo: string,
  promptLogin = true,
): NextResponse {
  const href = buildAuth0LoginHref({
    returnTo: appReturnTo,
    promptLogin,
  });
  return noStore(NextResponse.redirect(new URL(href, origin), 303));
}

/** Session check, then continue to the sanitized returnTo. */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const destination = resolvePostLoginDestination(
    url.searchParams.get("returnTo"),
  );

  const session = await auth0.getSession();
  if (!session) {
    return universalLoginRedirect(url.origin, destination, true);
  }

  return noStore(NextResponse.redirect(new URL(destination, url.origin), 303));
}
