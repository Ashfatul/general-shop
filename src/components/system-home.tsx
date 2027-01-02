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
}: {
  stores: DirectoryStore[];
  currentPage: number;
  totalPages: number;
  totalStores: number;
}) {
  const { locale, setLocale, t } = useLocale();
  const isBn = locale === "bn";
  const nextLocale = locale === "en" ? "bn" : "en";

  return (
    <main className="system-home">
      <header className="system-home-header">
        <Link aria-label={t("brand")} className="brand" href="/">
          <span aria-hidden="true" className="brand-mark">
            <Icon name="store" />
          </span>
          <span className="brand-name">{t("brand")}</span>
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

      <section className="system-home-intro">
        <p className="eyebrow">{t("systemHomeEyebrow")}</p>
        <h1>{t("systemHomeTitle")}</h1>
        <p>{t("systemHomeIntro")}</p>
        <div className="system-home-total">
          <strong>{totalStores}</strong>
          <span>{t("systemStoreCount")}</span>
        </div>
      </section>

      <section aria-labelledby="system-store-directory-title">
        <div className="system-directory-heading">
          <div>
            <h2 id="system-store-directory-title">{t("systemStoreDirectory")}</h2>
            <p>{t("systemStoreDirectoryIntro")}</p>
          </div>
        </div>

        {stores.length > 0 ? (
          <ul className="system-store-grid">
            {stores.map((store) => {
              const content = (
                <>
                  <div className="system-store-card-top">
                    <span aria-hidden="true" className="system-store-avatar">
                      {store.name.slice(0, 2).toUpperCase()}
                    </span>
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
                  <div>
                    <h3>{store.name}</h3>
                    <p className="system-store-host">
                      {store.customDomain ?? store.hostname}
                    </p>
                  </div>
                  <p className="system-store-description">
                    {store.description ||
                      (isBn
                        ? `${store.businessType ?? "Retail"} · রিয়েল-টাইম স্টোরফ্রন্ট`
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
                      {store.isPublished
                        ? t("openStorefront")
                        : t("storefrontUnavailable")}
                      {store.isPublished ? <Icon name="arrow" /> : null}
                    </span>
                  </div>
                </>
              );
              return (
                <li className="system-store-card" key={store.slug}>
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
          <p className="system-store-empty">{t("systemStoreDirectoryEmpty")}</p>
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
    </main>
  );
}


