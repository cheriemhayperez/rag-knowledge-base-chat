import { PUBLIC_HELP_LABEL } from "@/lib/config";
import { Brand } from "./Brand";
import styles from "./Header.module.css";

export type HeaderProps = {
  help?: boolean;
};

export function Header({ help = true }: HeaderProps) {
  return (
    <header className={styles.topBar}>
      <Brand />
      {help ? <span className={styles.help}>{PUBLIC_HELP_LABEL}</span> : null}
    </header>
  );
}
