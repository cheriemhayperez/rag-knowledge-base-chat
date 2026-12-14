import { inviteErrorMessage, parseInviteErrorReason } from "@/lib/invite-errors";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function InviteInvalidPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const raw = params.reason;
  const reasonValue = Array.isArray(raw) ? raw[0] : raw;
  const reason = parseInviteErrorReason(
    typeof reasonValue === "string" ? reasonValue : null,
  );

  return (
    <div style={{ padding: "2rem", maxWidth: "32rem" }}>
      <h1>Invitation unavailable</h1>
      <p data-testid="invite-invalid-message">{inviteErrorMessage(reason)}</p>
      <p>
        <a href="/auth/login?returnTo=/documents">Sign in</a>
        {" · "}
        <a href="/documents">Back to documents</a>
      </p>
    </div>
  );
}
