
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "@auth0/nextjs-auth0/client";
import { useEffect, useId, useRef, useState } from "react";
import {
  BrainLogo,
  ChatNavIcon,
  ChevronIcon,
  CloseIcon,
  DocumentsNavIcon,
  MenuIcon,
  SettingsNavIcon,
  TeamNavIcon,
  UserAvatarIcon,
} from "@/components/icons";
import { Button } from "@/components/ui";
import { useMembership } from "@/features/auth";
import { getApiAccessToken } from "@/lib/api/access-token";
import { NAV_GROUPS, type NavIconName } from "@/utils/nav";
import styles from "./Sidebar.module.css";

function NavIcon({ name }: { name: NavIconName }) {
  switch (name) {
    case "documents":
      return <DocumentsNavIcon />;
    case "chat":
      return <ChatNavIcon />;
    case "team":
      return <TeamNavIcon />;
    case "settings":
      return <SettingsNavIcon />;
  }
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const labelId = useId();
  const userMenuId = useId();

  const { user, isLoading } = useUser();
  const membership = useMembership();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const visibleGroups = NAV_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.permission) return true;

        if (membership.loading) {
          return (
            item.permission !== "accessTeam" &&
            item.permission !== "accessSettings"
          );
        }

        return membership.can(item.permission);
      }),
    }))
    .filter((group) => group.items.length > 0);

  const displayName =
    user?.name?.trim() ||
    user?.email?.trim() ||
    user?.nickname?.trim() ||
    null;

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!membership.hasActiveMembership) {
      return;
    }

    for (const href of ["/documents", "/chat", "/team", "/settings"]) {
      router.prefetch(href);
    }

    void getApiAccessToken().catch(() => undefined);
  }, [membership.hasActiveMembership, router]);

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
    if (!userMenuOpen) {
      return;
    }

    function onPointerDown(event: MouseEvent) {
      const target = event.target;

      if (!(target instanceof Node)) {
        return;
      }

      if (!userMenuRef.current?.contains(target)) {
        setUserMenuOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  function closeMobile() {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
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
        className={`${styles.overlay} ${
          mobileOpen ? styles.overlayVisible : ""
        }`}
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
              <p className={styles.brandName}>Knowledge Base</p>
              <p className={styles.brandSub}>Chat System</p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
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
          {visibleGroups.map((group) => (
            <div key={group.title} className={styles.navGroup}>
              <p className={styles.navGroupTitle}>{group.title}</p>

              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    className={`${styles.navItem} ${
                      active ? styles.navActive : ""
                    }`}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    data-tooltip={item.label}
                    title={collapsed ? item.label : undefined}
                    onClick={closeMobile}
                  >
                    <span className={styles.navIcon}>
                      <NavIcon name={item.icon} />
                    </span>

                    <span className={styles.navLabel}>
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={styles.authPanel} data-testid="sidebar-auth">
          {isLoading ? (
            <p
              className={styles.authStatus}
              data-testid="sidebar-auth-loading"
            >
              Checking session…
            </p>
          ) : user ? (
            <div className={styles.userMenu} ref={userMenuRef}>
              <div className={styles.userMenuHeader}>
                <div className={styles.userMenuIdentity}>
                  <span className={styles.userAvatar} aria-hidden="true">
                    <UserAvatarIcon />
                  </span>

                  <span className={styles.userMenuName}>
                    {displayName ?? "Signed in"}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={styles.userMenuToggle}
                  data-testid="sidebar-auth-user"
                  aria-label="Toggle account menu"
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  aria-controls={userMenuId}
                  title="Account menu"
                  onClick={() => setUserMenuOpen((open) => !open)}
                  leadingIcon={
                    <ChevronIcon
                      direction={userMenuOpen ? "up" : "down"}
                      size={16}
                    />
                  }
                />

                {userMenuOpen ? (
                  <div
                    id={userMenuId}
                    className={styles.userMenuPopover}
                    role="menu"
                    data-testid="sidebar-user-menu"
                  >
                    <a
                      href="/auth/logout"
                      className={styles.userMenuItem}
                      role="menuitem"
                      data-testid="sidebar-logout"
                      onClick={closeMobile}
                    >
                      Log out
                    </a>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className={styles.authActions}>
              <a
                href="/auth/login?returnTo=/documents"
                className={styles.authLinkPrimary}
                data-testid="sidebar-login"
                onClick={closeMobile}
              >
                Log in
              </a>

              <a
                href="/auth/login?screen_hint=signup&returnTo=/documents"
                className={styles.authLink}
                data-testid="sidebar-signup"
                onClick={closeMobile}
              >
                Sign up
              </a>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
