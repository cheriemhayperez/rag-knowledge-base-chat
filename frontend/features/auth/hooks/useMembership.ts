"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useUser } from "@auth0/nextjs-auth0/client";
import { setMembershipLossHandler } from "@/lib/api/client";
import {
  roleHasPermission,
  type AppPermission,
} from "@/lib/permissions";
import {
  classifyClientMeFailure,
  isAbortError,
} from "../classify-me-failure";
import { fetchMe, type MeMembership } from "../api/me";

const MEMBERSHIP_POLL_MS = 30_000;

export type MembershipState = {
  loading: boolean;
  selected: MeMembership | null;
  hasActiveMembership: boolean;
  accessDenied: boolean;
  unauthorized: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
  can: (permission: AppPermission) => boolean;
};

const MembershipContext = createContext<MembershipState | null>(null);

export function MembershipProvider({ children }: { children: ReactNode }) {
  const { user: authUser, isLoading: authLoading } = useUser();
  const [loading, setLoading] = useState(true);
  const [memberships, setMemberships] = useState<MeMembership[]>([]);
  const [denied, setDenied] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const membershipsRef = useRef(memberships);
  membershipsRef.current = memberships;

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
      setUnauthorized(false);
      setUnavailable(false);
      setLoading(false);
      return;
    }

    if (membershipsRef.current.length === 0) {
      setLoading(true);
    }

    try {
      const me = await fetchMe(controller.signal);
      if (!isCurrent()) return;

      setMemberships(me.memberships);
      setUnauthorized(false);
      setUnavailable(false);
      setDenied(me.memberships.length === 0);
    } catch (err) {
      if (isAbortError(err) || !isCurrent()) return;

      const kind = classifyClientMeFailure(err);

      if (kind === "deny_membership") {
        setMemberships([]);
        setUnauthorized(false);
        setUnavailable(false);
        setDenied(true);
        return;
      }

      if (kind === "unauthorized") {
        setMemberships([]);
        setDenied(false);
        setUnauthorized(true);
        setUnavailable(false);
        return;
      }

      setUnauthorized(false);
      setUnavailable(true);
      setDenied(false);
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

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    setMembershipLossHandler(() => {
      void refresh();
    });

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisible);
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
