import { AuthGuard } from "@/features/auth";
import styles from "./page.module.css";

export default function SettingsPage() {
  return (
    <AuthGuard permission="accessSettings">
      <div className={styles.page}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>Business settings</p>
          <h1 className={styles.title}>Settings</h1>
          <p className={styles.lead}>
            Workspace preferences will live here. User management moved to Team
            &amp; Permissions.
          </p>
        </header>
      </div>
    </AuthGuard>
  );
}
