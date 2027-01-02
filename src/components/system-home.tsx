"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import { Badge } from "@/components/ui";

type DirectoryStore = {
  name: string;
  slug: string;
  businessType: string | null;
  description: string;
  hostname: string;
  customDomain: string | null;
  productCount: number;
  createdAt: string;
  isPublished: boolean;
  url: string;
};

export function SystemHome({
  stores,
  currentPage,
  totalPages,
  totalStores,
  publishedStores,
}: {
  stores: DirectoryStore[];
  currentPage: number;
  totalPages: number;
  totalStores: number;
  publishedStores: number;
}) {
  const { locale, setLocale, t } = useLocale();
  const isBn = locale === "bn";
  const nextLocale = locale === "en" ? "bn" : "en";

  return (
    <main className="system-home">
      <div className="system-home-shell">
        <header className="system-home-header">
          <Link aria-label={t("brand")} className="brand" href="/">
            <span aria-hidden="true" className="brand-mark">
              <Icon name="store" />
            </span>
            <span className="system-home-brand-copy">
              <span className="brand-name">{t("brand")}</span>
              <small>{isBn ? "স্টোর ডিরেক্টরি" : "Store directory"}</small>
            </span>
          </Link>
          <div className="system-home-actions">
            <button
              aria-label={`${t("language")}: ${nextLocale === "bn" ? "বাংলা" : "English"}`}
              className="language-button"
              onClick={() => setLocale(nextLocale)}
              type="button"
            >
              <Icon name="language" />
              <span>{nextLocale === "bn" ? "বাংলা" : "English"}</span>
            </button>
            <Link className="account-login" href="/login">
              {t("signInButton")}
            </Link>
            <Link className="primary-link" href="/register">
              {t("registerNow")}
            </Link>
          </div>
        </header>

        <section className="system-home-hero">
          <div className="system-home-hero-copy">
            <p className="eyebrow">{t("systemHomeEyebrow")}</p>
            <h1>{t("systemHomeTitle")}</h1>
            <p className="system-home-hero-intro">{t("systemHomeIntro")}</p>
            <div className="system-home-flags">
              <span className="system-home-flag">
                <span className="stat-icon is-primary">
                  <Icon name="store" />
                </span>
                <span>
                  <strong>{totalStores}</strong>
                  <small>{t("systemStoreCount")}</small>
                </span>
              </span>
              <span className="system-home-flag">
                <span className="stat-icon is-success">
                  <Icon name="storefront" />
                </span>
                <span>
                  <strong>{publishedStores}</strong>
                  <small>{isBn ? "প্রকাশিত স্টোরফ্রন্ট" : "Published storefronts"}</small>
                </span>
              </span>
            </div>
          </div>
          <div aria-hidden="true" className="system-home-hero-art">
            <div className="system-home-art-glow" />
            <div className="system-home-art-card is-back">
              <span className="system-home-art-dot" />
              <span className="system-home-art-line" />
              <span className="system-home-art-line is-short" />
            </div>
            <div className="system-home-art-card is-front">
              <span className="system-home-art-icon">
                <Icon name="storefront" />
              </span>
              <div>
                <strong>{isBn ? "লাইভ স্টোরফ্রন্ট" : "Live storefront"}</strong>
                <small>{isBn ? "সাবডোমেইন ও কাস্টম ডোমেইন" : "Subdomains & custom domains"}</small>
              </div>
              <span className="system-home-art-status">
                <span />
                {isBn ? "অনলাইন" : "Online"}
              </span>
            </div>
          </div>
        </section>

        <section aria-labelledby="system-store-directory-title">
          <div className="system-directory-heading">
            <div>
              <p className="eyebrow">{isBn ? "ডিরেক্টরি" : "Directory"}</p>
              <h2 id="system-store-directory-title">{t("systemStoreDirectory")}</h2>
              <p>{t("systemStoreDirectoryIntro")}</p>
            </div>
            {totalStores > 0 ? (
              <span className="system-directory-count">
                {isBn
                  ? `পৃষ্ঠা ${currentPage} / ${totalPages}`
                  : `Page ${currentPage} of ${totalPages}`}
              </span>
            ) : null}
          </div>

          {stores.length > 0 ? (
            <ul className="system-store-grid">
              {stores.map((store) => {
                const initials = store.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part.charAt(0))
                  .join("")
                  .toUpperCase();
                const content = (
                  <>
                    <div className="system-store-card-top">
                      <span aria-hidden="true" className="system-store-avatar">
                        {initials || "ST"}
                      </span>
                      <div className="system-store-card-status">
                        {store.customDomain ? (
                          <Badge tone="info">
                            {isBn ? "কাস্টম ডোমেইন" : "Custom domain"}
                          </Badge>
                        ) : null}
                        <Badge tone={store.isPublished ? "success" : "warning"}>
                          {store.isPublished
                            ? isBn
                              ? "প্রকাশিত"
                              : "Published"
                            : isBn
                              ? "অপ্রকাশিত"
                              : "Unpublished"}
                        </Badge>
                      </div>
                    </div>
                    <div className="system-store-card-title">
                      <h3>{store.name}</h3>
                      <p className="system-store-host">
                        <Icon name="storefront" />
                        <span>{store.customDomain ?? store.hostname}</span>
                      </p>
                    </div>
                    <p className="system-store-description">
                      {store.description ||
                        (isBn
                          ? `${store.businessType ?? "খুচরা"} · রিয়েল-টাইম স্টোরফ্রন্ট`
                          : `${store.businessType ?? "Retail"} · Live storefront`)}
                    </p>
                    <div className="system-store-meta">
                      <span>
                        <Icon name="products" />
                        {store.productCount} {isBn ? "পণ্য" : "products"}
                      </span>
                      <span>
                        <Icon name="calendar" />
                        {new Date(store.createdAt).toLocaleDateString(
                          isBn ? "bn-BD" : "en-US",
                        )}
                      </span>
                    </div>
                    <div className="system-store-card-foot">
                      <span className="system-store-link-label">
                        {store.isPublished ? (
                          <>
                            {t("openStorefront")}
                            <span className="system-store-arrow">
                              <Icon name="arrow" />
                            </span>
                          </>
                        ) : (
                          <>
                            <Icon name="lock" />
                            {t("storefrontUnavailable")}
                          </>
                        )}
                      </span>
                    </div>
                  </>
                );
                return (
                  <li
                    className={`system-store-card${store.isPublished ? " is-published" : " is-unpublished"}`}
                    key={store.slug}
                  >
                    {store.isPublished ? (
                      <a
                        aria-label={`${t("openStorefront")}: ${store.name}`}
                        className="system-store-card-link"
                        href={store.url}
                      >
                        {content}
                      </a>
                    ) : (
                      <div className="system-store-card-link is-disabled" role="status">
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="system-store-empty">
              <span className="empty-state-icon">
                <Icon name="store" />
              </span>
              <p>{t("systemStoreDirectoryEmpty")}</p>
            </div>
          )}

          {totalPages > 1 ? (
            <nav aria-label={t("systemStorePagination")} className="system-pagination">
              {currentPage > 1 ? (
                <Link href={`/?page=${currentPage - 1}`}>{t("previousPage")}</Link>
              ) : (
                <span aria-disabled="true">{t("previousPage")}</span>
              )}
              <span>
                {t("page")} {currentPage} / {totalPages}
              </span>
              {currentPage < totalPages ? (
                <Link href={`/?page=${currentPage + 1}`}>{t("nextPage")}</Link>
              ) : (
                <span aria-disabled="true">{t("nextPage")}</span>
              )}
            </nav>
          ) : null}
        </section>
      </div>
    </main>
  );
}
