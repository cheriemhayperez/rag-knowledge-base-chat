"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  BrainLogo,
  ChatNavIcon,
  ChevronIcon,
  CloseIcon,
  DocumentsNavIcon,
  MenuIcon,
  SettingsNavIcon,
} from "@/components/icons";
import { Button } from "@/components/ui";
import styles from "./Sidebar.module.css";

type NavItem = {
  href: string;
  label: string;
  status: "live" | "soon";
  icon: "documents" | "chat" | "settings";
};

const navItems: NavItem[] = [
  { href: "/chat", label: "Chat", status: "live", icon: "chat" },
  { href: "/documents", label: "Documents", status: "live", icon: "documents" },
  { href: "#", label: "Settings", status: "soon", icon: "settings" },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  switch (name) {
    case "documents":
      return <DocumentsNavIcon />;
    case "chat":
      return <ChatNavIcon />;
    case "settings":
      return <SettingsNavIcon />;
  }
}

export function Sidebar() {
  const pathname = usePathname();
  const labelId = useId();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        iconOnly
        className={styles.mobileMenuButton}
        aria-expanded={mobileOpen}
        aria-controls={labelId}
        aria-label="Open navigation"
        onClick={() => setMobileOpen(true)}
        leadingIcon={<MenuIcon size={20} />}
      >
        <span className={styles.srOnly}>Open navigation</span>
      </Button>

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
              <BrainLogo />
            </span>
            <div className={styles.brandText}>
              <p className={styles.brandName}>
                <span className={styles.brandStrong}>KnowledgeBase</span>
                Chat
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconOnly
            className={styles.collapseButton}
            onClick={() => setCollapsed((value) => !value)}
            aria-pressed={collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            leadingIcon={
              <ChevronIcon
                className={styles.collapseIcon}
                direction={collapsed ? "right" : "left"}
              />
            }
          />

          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconOnly
            className={styles.mobileCloseButton}
            onClick={closeMobile}
            aria-label="Close navigation"
            leadingIcon={<CloseIcon />}
          />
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
      </aside>
    </>
  );
}
