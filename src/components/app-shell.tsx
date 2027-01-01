"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLocale } from "@/components/locale-provider";
import { Icon, type IconName } from "@/components/icon";
import type { MessageKey } from "@/i18n/messages";
import { appName } from "@/config/app";

const navigation: { href: string; label: MessageKey; icon: IconName }[] = [
  { href: "/", label: "home", icon: "home" },
  { href: "/sell", label: "sell", icon: "sell" },
  { href: "/orders", label: "orders", icon: "orders" },
  { href: "/products", label: "products", icon: "products" },
  { href: "/inventory", label: "inventory", icon: "inventory" },
  { href: "/customers", label: "customers", icon: "customers" },
  { href: "/purchases", label: "purchases", icon: "purchases" },
  { href: "/reports", label: "reports", icon: "reports" },
  { href: "/storefront", label: "storefront", icon: "storefront" },
  { href: "/billing", label: "billing", icon: "billing" },
  { href: "/settings/security", label: "securitySettingsNav", icon: "settings" },
  { href: "/settings/roles", label: "settings", icon: "settings" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function Brand() {
  const { t } = useLocale();
  const initial = appName.trim().charAt(0).toUpperCase() || "S";

  return (
    <Link aria-label={t("brand")} className="brand" href="/">
      <span aria-hidden="true" className="brand-mark">
        {initial}
      </span>
      <span className="brand-name">{t("brand")}</span>
    </Link>
  );
}

function NavigationLink({
  href,
  label,
  icon,
  active,
  onNavigate,
}: {
  href: string;
  label: MessageKey;
  icon: IconName;
  active: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useLocale();

  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`nav-link${active ? " is-active" : ""}`}
      href={href}
      onClick={onNavigate}
    >
      <Icon className="nav-icon" name={icon} />
      <span>{t(label)}</span>
    </Link>
  );
}

function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();
  const nextLocale = locale === "en" ? "bn" : "en";

  return (
    <button
      aria-label={`${t("language")}: ${nextLocale === "bn" ? "বাংলা" : "English"}`}
      className="language-button"
      onClick={() => setLocale(nextLocale)}
      type="button"
    >
      <Icon name="language" />
      <span>{nextLocale === "bn" ? "বাংলা" : "English"}</span>
    </button>
  );
}

export function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [account, setAccount] = useState<
    | { status: "checking" | "anonymous" | "error" }
    | { status: "authenticated"; email: string }
  >({ status: "checking" });
  const [signingOut, setSigningOut] = useState(false);
  const [accountError, setAccountError] = useState("");
  const { t } = useLocale();
  const primaryNavigation = navigation.slice(0, 3);
  const moreNavigation = navigation.slice(3);

  useEffect(() => {
    if (pathname === "/") {
      return;
    }

    const controller = new AbortController();

    async function loadAccount() {
      try {
        const response = await fetch("/api/v1/me", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (response.status === 401) {
          setAccount({ status: "anonymous" });
          return;
        }
        if (!response.ok) {
          throw new Error("Could not load the current account.");
        }

        const result = (await response.json()) as {
          user?: { email?: unknown };
        };
        if (typeof result.user?.email !== "string") {
          throw new Error("The current account response is invalid.");
        }
        setAccount({ status: "authenticated", email: result.user.email });
      } catch {
        if (!controller.signal.aborted) {
          setAccount({ status: "error" });
        }
      }
    }

    void loadAccount();
    return () => controller.abort();
  }, [pathname]);

  async function signOut() {
    setSigningOut(true);
    setAccountError("");

    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        setAccountError(t("logoutFailed"));
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setAccountError(t("logoutFailed"));
    } finally {
      setSigningOut(false);
    }
  }

  if (pathname === "/") {
    return <>{children}</>;
  }

  return (
    <div className="app-frame">
      <aside aria-label={t("mobileNavigation")} className="desktop-sidebar">
        <Brand />
        <div className="workspace-card">
          <span className="workspace-avatar" aria-hidden="true">
            {appName
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part.charAt(0).toUpperCase())
              .join("") || "S"}
          </span>
          <span className="workspace-copy">
            <span className="workspace-label">{t("workspace")}</span>
            <span className="workspace-status">
              <span className="status-dot" />
              {t("notConfigured")}
            </span>
          </span>
          <Icon className="workspace-chevron" name="chevron" />
        </div>
        <nav aria-label={t("mobileNavigation")} className="desktop-nav">
          <span className="nav-caption">{t("overview")}</span>
          {navigation.map((item) => (
            <NavigationLink
              active={isActive(pathname, item.href)}
              href={item.href}
              icon={item.icon}
              key={item.href}
              label={item.label}
            />
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="phase-icon" aria-hidden="true">
            <Icon name="spark" />
          </span>
          <span>
            <strong>{t("phaseFoundation")}</strong>
            <span className="sidebar-phase-copy">{t("inProgress")}</span>
          </span>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="topbar-context">
            <span className="topbar-context-label">{t("workspace")}</span>
            <span className="topbar-context-value">
              <span className="status-dot" />
              {t("notConfigured")}
            </span>
          </div>
          <div className="topbar-actions">
            <span className="online-indicator">
              <span className="status-dot" />
              {t("previewLabel")}
            </span>
            <LanguageSwitcher />
            <div className="account-actions">
              {account.status === "authenticated" ? (
                <>
                  <span className="account-email" title={account.email}>
                    {account.email}
                  </span>
                  <button
                    aria-label={t("logout")}
                    className="account-action-button"
                    disabled={signingOut}
                    onClick={() => void signOut()}
                    type="button"
                  >
                    <Icon name="logout" />
                    <span>{signingOut ? t("loggingOut") : t("logout")}</span>
                  </button>
                </>
              ) : account.status === "anonymous" ? (
                <Link className="account-login" href="/login">
                  {t("signInButton")}
                </Link>
              ) : account.status === "error" ? (
                <span className="account-session-error" role="status">
                  {t("accountStatusUnavailable")}
                </span>
              ) : (
                <span aria-hidden="true" className="user-avatar">
                  {appName.trim().charAt(0).toUpperCase() || "S"}
                </span>
              )}
              {accountError ? (
                <span className="account-session-error" role="alert">
                  {accountError}
                </span>
              ) : null}
            </div>
          </div>
        </header>

        <div className="page-slot">{children}</div>
      </div>

      <nav aria-label={t("mobileNavigation")} className="mobile-bottom-nav">
        {primaryNavigation.map((item) => (
          <NavigationLink
            active={isActive(pathname, item.href)}
            href={item.href}
            icon={item.icon}
            key={item.href}
            label={item.label}
            onNavigate={() => setMoreOpen(false)}
          />
        ))}
        <button
          aria-controls="mobile-more-menu"
          aria-expanded={moreOpen}
          className={`nav-link more-button${moreOpen ? " is-active" : ""}`}
          onClick={() => setMoreOpen((open) => !open)}
          type="button"
        >
          <Icon className="nav-icon" name="more" />
          <span>{t("more")}</span>
        </button>
      </nav>

      {moreOpen ? (
        <div className="mobile-more-layer">
          <button
            aria-label={t("closeMenu")}
            className="mobile-more-backdrop"
            onClick={() => setMoreOpen(false)}
            type="button"
          />
          <nav
            aria-label={t("allSections")}
            className="mobile-more-menu"
            id="mobile-more-menu"
          >
            <div className="mobile-more-heading">
              <strong>{t("allSections")}</strong>
              <button
                aria-label={t("closeMenu")}
                className="icon-button"
                onClick={() => setMoreOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            {moreNavigation.map((item) => (
              <NavigationLink
                active={isActive(pathname, item.href)}
                href={item.href}
                icon={item.icon}
                key={item.href}
                label={item.label}
                onNavigate={() => setMoreOpen(false)}
              />
            ))}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
