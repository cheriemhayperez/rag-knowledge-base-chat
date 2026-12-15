"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@auth0/nextjs-auth0/client";
import { Header } from "@/components/layout";
import { LoadingOverlay, Spinner } from "@/components/ui";
import { OnboardingForm } from "@/features/auth/components/OnboardingForm";
import { ONBOARDING_COPY, useMembership } from "@/features/auth";
import { buildAuth0LoginHref } from "@/lib/auth-membership-notice";
import styles from "./page.module.css";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useUser();
  const membership = useMembership();
  const [opening, setOpening] = useState(false);
  const navigatingRef = useRef(false);

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      window.location.assign(
        buildAuth0LoginHref({ returnTo: "/onboarding", promptLogin: true }),
      );
    }
  }, [authLoading, user]);

  useEffect(() => {
    if (membership.loading || opening) return;

    if (membership.hasActiveMembership) {
      router.replace("/documents");
    }
  }, [membership.loading, membership.hasActiveMembership, opening, router]);

  async function handleCreated() {
    setOpening(true);

    try {
      await membership.refresh();

      if (navigatingRef.current) return;

      navigatingRef.current = true;
      router.replace("/documents");
    } catch {
      navigatingRef.current = false;
      setOpening(false);
      throw new Error("Couldn't open your documents. Try again.");
    }
  }

  if (authLoading || (user && membership.loading && !opening)) {
    return (
      <div className={styles.state} data-testid="onboarding-loading">
        <Spinner size="sm" />
        Checking access…
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.state} data-testid="onboarding-redirecting">
        Redirecting to login…
      </div>
    );
  }

  if (membership.hasActiveMembership && !opening) {
    return (
      <div className={styles.state} data-testid="onboarding-redirecting">
        <Spinner size="sm" />
        Opening your workspace…
      </div>
    );
  }

  if (membership.blockedFromOnboarding) {
    return (
      <div className={styles.state} data-testid="onboarding-signing-out">
        <Spinner size="sm" />
        Signing you out…
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <Header />

      <div className={styles.page}>
        <p className={styles.eyebrow}>{ONBOARDING_COPY.eyebrow}</p>
        <h1 className={styles.title}>{ONBOARDING_COPY.title}</h1>
        <p className={styles.lead}>{ONBOARDING_COPY.lead}</p>
        <OnboardingForm onCreated={handleCreated} />
      </div>

      {opening ? (
        <LoadingOverlay
          title={ONBOARDING_COPY.openingTitle}
          message={ONBOARDING_COPY.openingLead}
          testId="workspace-opening"
        />
      ) : null}
    </div>
  );
}
