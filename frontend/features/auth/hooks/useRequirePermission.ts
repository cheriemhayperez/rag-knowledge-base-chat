"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { AppPermission } from "@/lib/permissions";
import { useMembership } from "./useMembership";

export function useRequirePermission(
  permission: AppPermission | undefined,
  forbiddenFallback: string,
) {
  const router = useRouter();
  const membership = useMembership();
  const forbidden = Boolean(
    permission && membership.hasActiveMembership && !membership.can(permission),
  );

  useEffect(() => {
    if (forbidden) {
      router.replace(forbiddenFallback);
    }
  }, [forbidden, forbiddenFallback, router]);

  return forbidden;
}
