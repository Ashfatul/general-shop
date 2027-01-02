"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "@/components/locale-provider";
import { useWorkspace } from "@/components/workspace-provider";
import { Icon, type IconName } from "@/components/icon";
import { appName } from "@/config/app";

type NavItem = {
  href: string;
  en: string;
  bn: string;
  icon: IconName;
  platformOnly?: boolean;
};

type NavGroup = {
  en: string;
  bn: string;
  items: NavItem[];
};

const navigationGroups: NavGroup[] = [
  {
    en: "Overview",
    bn: "সারসংক্ষেপ",
    items: [{ href: "/dashboard", en: "Dashboard", bn: "ড্যাশবোর্ড", icon: "dashboard" }],
  },
  {
    en: "Operations",
    bn: "পরিচালনা",
    items: [
      { href: "/sell", en: "Point of Sale", bn: "বিক্রয়", icon: "sell" },
      { href: "/orders", en: "Orders", bn: "অর্ডার", icon: "orders" },
      { href: "/products", en: "Products", bn: "পণ্য", icon: "products" },
      { href: "/categories", en: "Categories", bn: "ক্যাটাগরি", icon: "categories" },
      { href: "/inventory", en: "Inventory", bn: "স্টক", icon: "inventory" },
      { href: "/purchases", en: "Purchases", bn: "ক্রয়", icon: "purchases" },
    ],
  },
  {
    en: "People",
    bn: "মানুষ",
    items: [
      { href: "/customers", en: "Customers", bn: "গ্রাহক", icon: "customers" },
      { href: "/staff", en: "Staff & HR", bn: "কর্মী ও এইচআর", icon: "staff" },
    ],
  },
  {
    en: "Insights",
    bn: "বিশ্লেষণ",
    items: [{ href: "/reports", en: "Reports", bn: "রিপোর্ট", icon: "reports" }],
  },
  {
    en: "Store",
    bn: "স্টোর",
    items: [
      { href: "/storefront", en: "Storefront", bn: "স্টোরফ্রন্ট", icon: "storefront" },
      { href: "/billing", en: "Billing", bn: "বিলিং", icon: "billing" },
      { href: "/settings", en: "Settings", bn: "সেটিংস", icon: "settings" },
    ],
  },
  {
    en: "Platform",
    bn: "প্ল্যাটফর্ম",
    items: [
      { href: "/platform/stores", en: "Stores", bn: "স্টোর তালিকা", icon: "store", platformOnly: true },
      { href: "/platform/permissions", en: "Permissions", bn: "পারমিশন", icon: "shield", platformOnly: true },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard" || pathname === "/";
  if (href === "/settings") return pathname.startsWith("/settings");
  if (href === "/products") {
    return pathname === "/products" || pathname.startsWith("/products/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand({ compact = false }: { compact?: boolean }) {
  const { locale } = useLocale();
  const initial = appName.trim().charAt(0).toUpperCase() || "S";
  return (
    <Link aria-label={appName} className={`brand${compact ? " brand-compact" : ""}`} href="/">
      <span aria-hidden="true" className="brand-mark">
        {initial}
      </span>
      {!compact ? (
        <span className="brand-name">{locale === "bn" ? "জেনারেল শপ" : appName}</span>
      ) : null}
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

function WorkspaceSwitcher() {
  const { locale } = useLocale();
  const { account, activeShop, activeShopId, setActiveShopId } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isBn = locale === "bn";
  const stores = account?.stores ?? [];
  const filtered = stores.filter((store) =>
    store.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="workspace-switcher" ref={wrapperRef}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        className="workspace-card"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span aria-hidden="true" className="workspace-avatar">
          {activeShop
            ? activeShop.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part.charAt(0).toUpperCase())
                .join("")
            : "GS"}
        </span>
        <span className="workspace-copy">
          <span className="workspace-label">{isBn ? "সক্রিয় স্টোর" : "Active store"}</span>
          <span className="workspace-status">
            <span className={`status-dot${activeShop ? " is-online" : ""}`} />
            {activeShop ? activeShop.name : isBn ? "স্টোর নির্বাচন করুন" : "Select a store"}
          </span>
        </span>
        <Icon className="workspace-chevron" name="chevronDown" />
      </button>
      {open ? (
        <div className="workspace-menu" role="listbox">
          <div className="workspace-menu-search">
            <Icon name="search" />
            <input
              aria-label={isBn ? "স্টোর খুঁজুন" : "Search stores"}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={isBn ? "স্টোর খুঁজুন..." : "Search stores..."}
              value={query}
            />
          </div>
          {filtered.length === 0 ? (
            <p className="workspace-menu-empty">
              {isBn ? "কোনো স্টোর নেই।" : "No stores available."}
            </p>
          ) : (
            filtered.map((store) => (
              <button
                className={`workspace-menu-item${store.id === activeShopId ? " is-active" : ""}`}
                key={store.id}
                onClick={() => {
                  setActiveShopId(store.id);
                  setOpen(false);
                }}
                type="button"
              >
                <span>
                  <strong>{store.name}</strong>
                  <small>
                    {store.role} · {store.serviceStatus.replaceAll("_", " ")}
                  </small>
                </span>
                {store.id === activeShopId ? <Icon name="check" /> : null}
              </button>
            ))
          )}
          <div className="workspace-menu-footer">
            <Link href="/onboarding" onClick={() => setOpen(false)}>
              <Icon name="plus" /> {isBn ? "নতুন স্টোর" : "New store"}
            </Link>
            <Link href="/settings?tab=store" onClick={() => setOpen(false)}>
              <Icon name="settings" /> {isBn ? "স্টোর সেটিংস" : "Store settings"}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu() {
  const { locale } = useLocale();
  const router = useRouter();
  const { account, status, refresh } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isBn = locale === "bn";

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) return;
      await refresh();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (status === "loading") {
    return <span aria-hidden="true" className="user-avatar skeleton-avatar" />;
  }

  if (status === "anonymous" || !account) {
    return (
      <Link className="primary-button account-login" href="/login">
        {isBn ? "সাইন ইন" : "Sign in"}
      </Link>
    );
  }

  const displayName = account.name || account.email?.split("@")[0] || (isBn ? "ব্যবহারকারী" : "User");
  const isSuperAdmin = account.platformRoles.includes("SUPER_ADMIN");

  return (
    <div className="account-menu" ref={wrapperRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className="account-trigger"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span aria-hidden="true" className="user-avatar">
          {displayName.trim().slice(0, 2).toUpperCase()}
        </span>
        <span className="account-trigger-copy">
          <strong>{displayName}</strong>
          <small>{isSuperAdmin ? "Super Admin" : account.stores[0]?.role ?? "Account"}</small>
        </span>
        <Icon name="chevronDown" />
      </button>
      {open ? (
        <div className="account-dropdown" role="menu">
          <div className="account-dropdown-head">
            <span aria-hidden="true" className="user-avatar user-avatar-lg">
              {displayName.trim().slice(0, 2).toUpperCase()}
            </span>
            <div>
              <strong>{displayName}</strong>
              <span>{account.email}</span>
              {isSuperAdmin ? <em>Super Admin</em> : null}
            </div>
          </div>
          <div className="account-dropdown-links">
            <Link href="/dashboard" onClick={() => setOpen(false)} role="menuitem">
              <Icon name="dashboard" /> {isBn ? "ড্যাশবোর্ড" : "Dashboard"}
            </Link>
            <Link href="/settings?tab=profile" onClick={() => setOpen(false)} role="menuitem">
              <Icon name="user" /> {isBn ? "প্রোফাইল সেটিংস" : "Profile settings"}
            </Link>
            <Link href="/settings?tab=security" onClick={() => setOpen(false)} role="menuitem">
              <Icon name="shield" /> {isBn ? "নিরাপত্তা ও 2FA" : "Security & 2FA"}
            </Link>
            <Link href="/storefront" onClick={() => setOpen(false)} role="menuitem">
              <Icon name="storefront" /> {isBn ? "স্টোরফ্রন্ট" : "Storefront"}
            </Link>
            <Link href="/billing" onClick={() => setOpen(false)} role="menuitem">
              <Icon name="billing" /> {isBn ? "বিলিং" : "Billing"}
            </Link>
            {isSuperAdmin ? (
              <Link href="/platform/stores" onClick={() => setOpen(false)} role="menuitem">
                <Icon name="store" /> {isBn ? "প্ল্যাটফর্ম স্টোর" : "Platform stores"}
              </Link>
            ) : null}
          </div>
          <button
            className="account-dropdown-logout"
            disabled={signingOut}
            onClick={() => void signOut()}
            role="menuitem"
            type="button"
          >
            <Icon name="logout" />
            {signingOut
              ? isBn
                ? "সাইন আউট হচ্ছে..."
                : "Signing out..."
              : isBn
                ? "সাইন আউট"
                : "Sign out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const { account, activeShop, status } = useWorkspace();
  const [moreOpen, setMoreOpen] = useState(false);
  const isBn = locale === "bn";
  const isSuperAdmin = Boolean(account?.platformRoles.includes("SUPER_ADMIN"));

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  if (pathname === "/" || pathname === "/sell") {
    return <>{children}</>;
  }

  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.platformOnly || isSuperAdmin),
    }))
    .filter((group) => group.items.length > 0);
  const allItems = visibleGroups.flatMap((group) => group.items);
  const mobilePrimary = ["/dashboard", "/sell", "/orders", "/products"]
    .map((href) => allItems.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));
  const mobileMore = allItems.filter(
    (item) => !mobilePrimary.some((primary) => primary.href === item.href),
  );

  return (
    <div className="app-frame">
      <aside aria-label={isBn ? "মূল নেভিগেশন" : "Main navigation"} className="desktop-sidebar">
        <div className="sidebar-top">
          <Brand />
          <Link aria-label={isBn ? "সারসংক্ষেপ" : "Overview"} className="sidebar-home-icon" href="/dashboard">
            <Icon name="dashboard" />
          </Link>
        </div>
        <WorkspaceSwitcher />
        <nav className="desktop-nav">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.en}>
              <span className="nav-caption">{isBn ? group.bn : group.en}</span>
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={`nav-link${active ? " is-active" : ""}`}
                    href={item.href}
                    key={item.href}
                  >
                    <Icon className="nav-icon" name={item.icon} />
                    <span>{isBn ? item.bn : item.en}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="phase-icon" aria-hidden="true">
            <Icon name="spark" />
          </span>
          <span>
            <strong>{isBn ? "জেনারেল শপ" : "General Shop"}</strong>
            <span className="sidebar-phase-copy">
              {isBn ? "রিয়েল-টাইম অপারেশন" : "Live retail workspace"}
            </span>
          </span>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="topbar-context">
            <span className="topbar-context-label">{isBn ? "সক্রিয় স্টোর" : "Workspace"}</span>
            <span className="topbar-context-value">
              <span className={`status-dot${activeShop ? " is-online" : ""}`} />
              {status === "loading"
                ? isBn
                  ? "লোড হচ্ছে..."
                  : "Loading..."
                : activeShop
                  ? activeShop.name
                  : isBn
                    ? "কোনো স্টোর নেই"
                    : "No store selected"}
            </span>
          </div>
          <div className="topbar-actions">
            <span className="online-indicator">
              <span className="status-dot is-online" />
              {isBn ? "লাইভ" : "Live"}
            </span>
            <LanguageSwitcher />
            <AccountMenu />
          </div>
        </header>

        <div className="page-slot">{children}</div>
      </div>

      <nav aria-label={isBn ? "মোবাইল নেভিগেশন" : "Mobile navigation"} className="mobile-bottom-nav">
        {mobilePrimary.map((item) => (
          <Link
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
            className={`nav-link${isActive(pathname, item.href) ? " is-active" : ""}`}
            href={item.href}
            key={item.href}
            onClick={() => setMoreOpen(false)}
          >
            <Icon className="nav-icon" name={item.icon} />
            <span>{isBn ? item.bn : item.en}</span>
          </Link>
        ))}
        <button
          aria-controls="mobile-more-menu"
          aria-expanded={moreOpen}
          className={`nav-link more-button${moreOpen ? " is-active" : ""}`}
          onClick={() => setMoreOpen((open) => !open)}
          type="button"
        >
          <Icon className="nav-icon" name="more" />
          <span>{isBn ? "আরও" : "More"}</span>
        </button>
      </nav>

      {moreOpen ? (
        <div className="mobile-more-layer">
          <button
            aria-label={isBn ? "মেনু বন্ধ করুন" : "Close menu"}
            className="mobile-more-backdrop"
            onClick={() => setMoreOpen(false)}
            type="button"
          />
          <nav
            aria-label={isBn ? "সব বিভাগ" : "All sections"}
            className="mobile-more-menu"
            id="mobile-more-menu"
          >
            <div className="mobile-more-heading">
              <strong>{isBn ? "সব বিভাগ" : "All sections"}</strong>
              <button
                aria-label={isBn ? "মেনু বন্ধ করুন" : "Close menu"}
                className="icon-button"
                onClick={() => setMoreOpen(false)}
                type="button"
              >
                <Icon name="x" />
              </button>
            </div>
            {mobileMore.map((item) => (
              <Link
                className={`nav-link${isActive(pathname, item.href) ? " is-active" : ""}`}
                href={item.href}
                key={item.href}
                onClick={() => setMoreOpen(false)}
              >
                <Icon className="nav-icon" name={item.icon} />
                <span>{isBn ? item.bn : item.en}</span>
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
