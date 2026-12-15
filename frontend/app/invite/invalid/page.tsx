import { InviteUnavailable } from "@/features/auth/components/InviteUnavailable";
import { parseInviteErrorReason } from "@/lib/invite-errors";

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

  return <InviteUnavailable reason={reason} />;
}
