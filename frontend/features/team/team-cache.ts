import type {
  ManagedInvitation,
  ManagedMember,
} from "@/features/team/types/users";

const TEAM_LIST_TTL_MS = 20_000;

type TeamListCache = {
  businessId: string;
  members: ManagedMember[];
  invitations: ManagedInvitation[];
  fetchedAt: number;
};

let cache: TeamListCache | null = null;

export function readTeamListCache(businessId: string): TeamListCache | null {
  if (!cache || cache.businessId !== businessId) {
    return null;
  }
  return cache;
}

export function teamListCacheIsFresh(businessId: string): boolean {
  const current = readTeamListCache(businessId);
  if (!current) {
    return false;
  }
  return Date.now() - current.fetchedAt < TEAM_LIST_TTL_MS;
}

export function writeTeamListCache(
  businessId: string,
  members: ManagedMember[],
  invitations: ManagedInvitation[],
): void {
  cache = {
    businessId,
    members,
    invitations,
    fetchedAt: Date.now(),
  };
}
