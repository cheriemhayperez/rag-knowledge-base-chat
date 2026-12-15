import { ChatContainer } from "@/features/chat";
import styles from "./page.module.css";

export default function ChatPage() {
  return (
    <div className={styles.page}>
      <div className={styles.curveBg} aria-hidden="true">
        <svg
          className={styles.curveSvg}
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
        >
          <path
            d="M0 0H1440V150C1280 210 1120 255 960 240C740 220 620 310 420 300C220 290 100 230 0 190V0Z"
            fill="url(#chatTopCurve)"
          />
          <defs>
            <linearGradient
              id="chatTopCurve"
              x1="0"
              y1="0"
              x2="0"
              y2="420"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="var(--primary-soft)" />
              <stop offset="0.55" stopColor="var(--bg-accent)" />
              <stop offset="1" stopColor="var(--surface)" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <ChatContainer />
    </div>
  );
}
