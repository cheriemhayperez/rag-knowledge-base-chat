import type { InviteErrorReason } from "@/lib/invite-errors";

export type InviteIconTone = "success" | "warning" | "danger";

export type InviteUnavailableProps = {
  reason: InviteErrorReason;
};
