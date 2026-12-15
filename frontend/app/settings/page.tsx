import { PageHeader } from "@/components/layout";
import { AuthGuard } from "@/features/auth";

export default function SettingsPage() {
  return (
    <AuthGuard permission="accessSettings">
      <PageHeader
        eyebrow="Business settings"
        title="Settings"
        lead="Workspace preferences will live here. User management lives under User Management."
      />
    </AuthGuard>
  );
}
