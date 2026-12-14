import { AuthGuard } from "@/features/auth";
import { UsersSection } from "@/features/team";
import styles from "./page.module.css";

export default function TeamPermissionsPage() {
  return (
    <AuthGuard permission="accessTeam">
      <div className={styles.page}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>Access control</p>
          <h1 className={styles.title}>Team & Permissions</h1>
          <p className={styles.lead}>
            Manage members and invitations for this knowledge workspace.
          </p>
        </header>

        <UsersSection />
      </div>
    </AuthGuard>
  );
}
