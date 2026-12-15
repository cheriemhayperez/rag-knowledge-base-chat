"use client";

import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import type { MembersSectionProps } from "@/features/team/types/users";
import {
  canReactivateMemberAccess,
  canRevokeMemberAccess,
} from "@/lib/permissions";
import styles from "./UsersSection.module.css";

export function MembersSection({
  members,
  actorRole,
  pending,
  onRevoke,
  onReactivate,
}: MembersSectionProps) {
  if (members.length === 0) {
    return (
      <p className={styles.empty} data-testid="members-empty">
        No members yet.
      </p>
    );
  }

  return (
    <Table
      minWidth={640}
      wrapClassName={styles.stackTable}
      data-testid="members-table"
    >
      <TableHead>
        <TableRow>
          <TableHeader>Email</TableHeader>
          <TableHeader>Role</TableHeader>
          <TableHeader>Status</TableHeader>
          <TableHeader>Actions</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {members.map((member) => {
          const showRevoke = canRevokeMemberAccess(
            actorRole,
            member.role,
            member.status,
          );
          const showReactivate = canReactivateMemberAccess(
            actorRole,
            member.role,
            member.status,
          );
          return (
            <TableRow key={member.userId}>
              <TableCell>{member.email ?? "—"}</TableCell>
              <TableCell>
                <Badge>{member.role}</Badge>
              </TableCell>
              <TableCell>
                <Badge
                  tone={member.status === "active" ? "success" : "default"}
                >
                  {member.status}
                </Badge>
              </TableCell>
              <TableCell>
                {showRevoke ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => onRevoke(member.userId)}
                    data-testid={`revoke-member-${member.userId}`}
                  >
                    Revoke Access
                  </Button>
                ) : showReactivate ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => onReactivate(member.userId)}
                    data-testid={`reactivate-member-${member.userId}`}
                  >
                    Reactivate Access
                  </Button>
                ) : (
                  <span className={styles.mutedAction}>—</span>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
