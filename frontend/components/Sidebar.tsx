"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { listDocuments } from "@/lib/api/documents";
import { getBusinessId } from "@/lib/config";
import styles from "./Sidebar.module.css";

type NavItem = {
  href: string;
  label: string;
  status: "live" | "soon";
  icon: "documents" | "chat" | "prompts" | "settings";
};

const navItems: NavItem[] = [
  { href: "/chat", label: "Chat", status: "live", icon: "chat" },
  { href: "/documents", label: "Documents", status: "live", icon: "documents" },
  { href: "#", label: "Prompt Library", status: "soon", icon: "prompts" },
  { href: "#", label: "Settings", status: "soon", icon: "settings" },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "documents":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h5" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
        </svg>
      );
    case "prompts":
      return (
        <svg {...common}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          <path d="M8 7h8M8 11h6" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
  }
}

export function Sidebar() {
  const pathname = usePathname();
  const labelId = useId();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [docCount, setDocCount] = useState<number | null>(null);
  const [readyCount, setReadyCount] = useState<number | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      if (!getBusinessId()) {
        setDocCount(0);
        setReadyCount(0);
        return;
      }
      try {
        const result = await listDocuments();
        if (cancelled) {
          return;
        }
        setDocCount(result.documents.length);
        setReadyCount(
          result.documents.filter(
            (doc) => doc.status.trim().toLowerCase() === "ready",
          ).length,
        );
      } catch {
        if (!cancelled) {
          setDocCount(null);
          setReadyCount(null);
        }
      }
    }

    void loadStats();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  function closeMobile() {
    setMobileOpen(false);
  }

  const knowledgeReady =
    readyCount !== null && docCount !== null && readyCount > 0;
  const knowledgeLabel =
    docCount === null
      ? "Loading…"
      : `${docCount} document${docCount === 1 ? "" : "s"}`;

  return (
    <>
      <button
        type="button"
        className={styles.mobileMenuButton}
        aria-expanded={mobileOpen}
        aria-controls={labelId}
        onClick={() => setMobileOpen(true)}
      >
        <span className={styles.srOnly}>Open navigation</span>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      <div
        className={`${styles.overlay} ${mobileOpen ? styles.overlayVisible : ""}`}
        onClick={closeMobile}
        aria-hidden="true"
      />

      <div
        className={[
          styles.sidebarSpacer,
          collapsed ? styles.sidebarSpacerCollapsed : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-hidden="true"
      />

      <aside
        id={labelId}
        className={[
          styles.sidebar,
          collapsed ? styles.collapsed : "",
          mobileOpen ? styles.mobileOpen : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="Primary"
      >
        <div className={styles.topRow}>
          <div className={styles.brand}>
            <span className={styles.logoMark} aria-hidden="true">
              KB
            </span>
            <div className={styles.brandText}>
              <p className={styles.brandName}>KnowledgeBaseChat</p>
              <p className={styles.brandTag}>Your AI Knowledge Assistant</p>
            </div>
          </div>

          <button
            type="button"
            className={styles.collapseButton}
            onClick={() => setCollapsed((value) => !value)}
            aria-pressed={collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg
              className={styles.collapseIcon}
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {collapsed ? (
                <path d="M9 6l6 6-6 6" />
              ) : (
                <path d="M15 6l-6 6 6 6" />
              )}
            </svg>
          </button>

          <button
            type="button"
            className={styles.mobileCloseButton}
            onClick={closeMobile}
            aria-label="Close navigation"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav className={styles.nav} aria-label="Workspace">
          {navItems.map((item) => {
            const tooltip =
              item.status === "soon" ? `${item.label} (Coming soon)` : item.label;

            if (item.status === "soon") {
              return (
                <span
                  key={item.label}
                  className={`${styles.navItem} ${styles.navSoon}`}
                  aria-disabled="true"
                  data-tooltip={tooltip}
                  title={collapsed ? tooltip : undefined}
                >
                  <span className={styles.navIcon}>
                    <NavIcon name={item.icon} />
                  </span>
                  <span className={styles.navLabel}>{item.label}</span>
                  <span className={styles.soonBadge}>Soon</span>
                </span>
              );
            }

            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navItem} ${active ? styles.navActive : ""}`}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? item.label : undefined}
                data-tooltip={item.label}
                title={collapsed ? item.label : undefined}
                onClick={closeMobile}
              >
                <span className={styles.navIcon}>
                  <NavIcon name={item.icon} />
                </span>
                <span className={styles.navLabel}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.knowledgeCard}>
          <div className={styles.knowledgeHeader}>
            <p className={styles.knowledgeTitle}>My Knowledge Base</p>
            <span
              className={`${styles.knowledgeStatus} ${
                knowledgeReady ? styles.knowledgeReady : styles.knowledgeMuted
              }`}
            >
              {knowledgeReady ? "Ready" : docCount === 0 ? "Empty" : "Waiting"}
            </span>
          </div>
          <p className={styles.knowledgeCount}>{knowledgeLabel}</p>
          <Link
            href="/documents"
            className={styles.uploadButton}
            onClick={closeMobile}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 16V4" />
              <path d="M7 9l5-5 5 5" />
              <path d="M4 20h16" />
            </svg>
            <span>Upload Documents</span>
          </Link>
        </div>
      </aside>
    </>
  );
}
