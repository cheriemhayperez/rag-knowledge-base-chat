"use client";

import type { ReactNode } from "react";
import { Brand } from "@/components/layout";
import { Button } from "@/components/ui";
import {
  BanIcon,
  BuildingIcon,
  ChevronIcon,
  CircleCheckIcon,
  ClockIcon,
  UserXIcon,
} from "@/components/icons";
import {
  INVITE_COPY,
  INVITE_DETAILS,
  INVITE_ICON_TONES,
  INVITE_TITLES,
} from "@/features/auth/constants";
import { useMembership } from "@/features/auth/hooks/useMembership";
import type { InviteIconTone, InviteUnavailableProps } from "@/features/auth/types/invite";
import type { InviteErrorReason } from "@/lib/invite-errors";
import { buildAuth0LoginHref } from "@/lib/auth-membership-notice";
import styles from "./InviteUnavailable.module.css";

export function inviteStatusIcon(reason: InviteErrorReason): ReactNode {
  switch (reason) {
    case "accepted":
      return <CircleCheckIcon />;
    case "expired":
      return <ClockIcon />;
    case "mismatch":
      return <UserXIcon />;
    case "other_company":
      return <BuildingIcon />;
    case "revoked":
    case "unavailable":
    default:
      return <BanIcon />;
  }
}

export function inviteStatusPresentation(reason: InviteErrorReason): {
  tone: InviteIconTone;
  node: ReactNode;
} {
  return {
    tone: INVITE_ICON_TONES[reason],
    node: inviteStatusIcon(reason),
  };
}

export function InviteUnavailable({ reason }: InviteUnavailableProps) {
  const membership = useMembership();
  const canOpenWorkspace = membership.hasActiveMembership;
  const showContinue =
    canOpenWorkspace &&
    (reason === "accepted" || reason === "other_company");
  const icon = inviteStatusPresentation(reason);
  const showSignIn =
    !membership.loading &&
    (reason === "mismatch" ||
      (membership.unauthorized && (reason === "accepted" || showContinue)));
  const showBack = !membership.loading && !showContinue && !showSignIn;

  return (
    <div className={styles.shell}>
      <div className={styles.card}>
        <div className={styles.brandRow}>
          <Brand compact size={20} />
        </div>

        <div
          className={styles.icon}
          data-tone={icon.tone}
          aria-hidden="true"
        >
          {icon.node}
        </div>

        <h1 className={styles.title}>{INVITE_TITLES[reason]}</h1>
        <p className={styles.detail}>
          <span data-testid="invite-invalid-message">
            {INVITE_DETAILS[reason]}
          </span>
        </p>

        {showContinue && reason === "accepted" ? (
          <p className={styles.lead} data-testid="invite-accepted-has-access">
            {INVITE_COPY.acceptedHasAccess}
          </p>
        ) : null}

        {reason === "accepted" && !membership.loading && !canOpenWorkspace ? (
          <p className={styles.lead} data-testid="invite-accepted-no-access">
            {INVITE_COPY.acceptedNoAccess}
          </p>
        ) : null}

        <div className={styles.actions}>
          {showContinue ? (
            <Button
              type="button"
              size="lg"
              trailingIcon={<ChevronIcon direction="right" size={16} />}
              onClick={() => {
                window.location.assign("/documents");
              }}
              data-testid="invite-continue-workspace"
            >
              {INVITE_COPY.continue}
            </Button>
          ) : null}
          {showSignIn ? (
            <Button
              type="button"
              variant={showContinue ? "outline" : "primary"}
              size="lg"
              trailingIcon={<ChevronIcon direction="right" size={16} />}
              onClick={() => {
                window.location.assign(
                  buildAuth0LoginHref({
                    returnTo: "/documents",
                    promptLogin: true,
                  }),
                );
              }}
              data-testid="invite-sign-in"
            >
              {INVITE_COPY.signIn}
            </Button>
          ) : null}
          {showBack ? (
            <Button
              type="button"
              size="lg"
              trailingIcon={<ChevronIcon direction="right" size={16} />}
              onClick={() => {
                window.location.assign("/");
              }}
              data-testid="invite-home"
            >
              {INVITE_COPY.back}
            </Button>
          ) : null}
        </div>

        <p className={styles.help}>{INVITE_COPY.help}</p>
      </div>
    </div>
  );
}
