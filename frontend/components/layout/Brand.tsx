import { BrainLogo } from "@/components/icons";
import { APP_NAME } from "@/lib/config";
import styles from "./Brand.module.css";

export type BrandProps = {
  size?: number;
  compact?: boolean;
};

export function Brand({ size = 22, compact = false }: BrandProps) {
  return (
    <div className={`${styles.brand}${compact ? ` ${styles.compact}` : ""}`}>
      <span className={styles.brandMark} aria-hidden="true">
        <BrainLogo size={size} />
      </span>
      <span className={styles.brandName}>{APP_NAME}</span>
    </div>
  );
}
