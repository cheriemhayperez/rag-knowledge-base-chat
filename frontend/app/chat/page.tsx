import { ChatView } from "./ChatView";
import styles from "./page.module.css";

export default function ChatPage() {
  return (
    <div className={styles.page}>
      <ChatView />
    </div>
  );
}
