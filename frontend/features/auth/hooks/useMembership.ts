"use client";

import {
  createContext,
  createElement,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useUser } from "@auth0/nextjs-auth0/client";
import { setMembershipLossHandler } from "@/lib/api/client";
import { roleHasPermission } from "@/lib/permissions";
import type { MembershipState } from "@/features/auth/types/business";
import {
  classifyClientMeFailure,
  isAbortError,
} from "../classify-me-failure";
import { MEMBERSHIP_POLL_MS } from "../constants";
import { fetchMe, type MeMembership } from "../api/me";

const MembershipContext = createContext<MembershipState | null>(null);

export function MembershipProvider({ children }: { children: ReactNode }) {
  const { user: authUser, isLoading: authLoading } = useUser();
  const [loading, setLoading] = useState(true);
  const [memberships, setMemberships] = useState<MeMembership[]>([]);
  const [denied, setDenied] = useState(false);
  const [blockedFromOnboarding, setBlockedFromOnboarding] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (authLoading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    const isCurrent = () =>
      requestId === requestIdRef.current && !controller.signal.aborted;

    if (!authUser) {
      if (!isCurrent()) return;
      setMemberships([]);
      setDenied(false);
      setBlockedFromOnboarding(false);
      setUnauthorized(false);
      setUnavailable(false);
      setLoading(false);
      return;
    }

    try {
      const me = await fetchMe(controller.signal);
      if (!isCurrent()) return;

      setMemberships(me.memberships);
      setUnauthorized(false);
      setUnavailable(false);
      setDenied(me.memberships.length === 0);
      setBlockedFromOnboarding(false);
    } catch (err) {
      if (isAbortError(err) || !isCurrent()) return;

      const kind = classifyClientMeFailure(err);

      if (kind === "needs_onboarding") {
        setMemberships([]);
        setUnauthorized(false);
        setUnavailable(false);
        setDenied(true);
        setBlockedFromOnboarding(false);
        return;
      }

      if (kind === "deny_membership") {
        setMemberships([]);
        setUnauthorized(false);
        setUnavailable(false);
        setDenied(true);
        setBlockedFromOnboarding(true);
        return;
      }

      if (kind === "unauthorized") {
        setMemberships([]);
        setDenied(false);
        setBlockedFromOnboarding(false);
        setUnauthorized(true);
        setUnavailable(false);
        return;
      }

      setUnauthorized(false);
      setUnavailable(true);
      setDenied(false);
      setBlockedFromOnboarding(false);
    } finally {
      if (isCurrent()) {
        setLoading(false);
      }
    }
  }, [authLoading, authUser]);

  useEffect(() => {
    void refresh();
    return () => {
      abortRef.current?.abort();
    };
  }, [refresh]);

  useEffect(() => {
    if (!authUser || authLoading) return;

    const intervalId = window.setInterval(() => {
      void refresh();
    }, MEMBERSHIP_POLL_MS);

    setMembershipLossHandler(() => {
      void refresh();
    });

    return () => {
      window.clearInterval(intervalId);
      setMembershipLossHandler(null);
    };
  }, [authUser, authLoading, refresh]);

  const selected = memberships[0] ?? null;
  const hasActiveMembership = Boolean(selected);
  const accessDenied =
    Boolean(authUser) &&
    !authLoading &&
    !loading &&
    !unauthorized &&
    !unavailable &&
    denied &&
    !hasActiveMembership;

  const value = useMemo<MembershipState>(
    () => ({
      loading: authLoading || loading,
      selected,
      hasActiveMembership,
      accessDenied,
      blockedFromOnboarding,
      unauthorized,
      unavailable,
      refresh,
      can: (permission) => roleHasPermission(selected?.role, permission),
    }),
    [
      authLoading,
      loading,
      selected,
      hasActiveMembership,
      accessDenied,
      blockedFromOnboarding,
      unauthorized,
      unavailable,
      refresh,
    ],
  );

  return createElement(MembershipContext.Provider, { value }, children);
}

export function useMembership(): MembershipState {
  const ctx = useContext(MembershipContext);
  if (!ctx) {
    throw new Error("useMembership must be used within MembershipProvider");
  }
  return ctx;
}
