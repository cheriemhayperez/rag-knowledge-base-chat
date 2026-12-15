import { PageHeader } from "@/components/layout";
import { AuthGuard } from "@/features/auth";
import { UsersSection } from "@/features/team";

export default function TeamPermissionsPage() {
  return (
    <AuthGuard permission="accessTeam">
      <PageHeader
        eyebrow="Access control"
        title="User Management"
        lead="Manage users, roles, and invitations for this knowledge workspace."
      >
        <UsersSection />
      </PageHeader>
    </AuthGuard>
  );
}
