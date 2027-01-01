"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type DirectoryStore = {
  name: string;
  slug: string;
  hostname: string;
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
  const nextLocale = locale === "en" ? "bn" : "en";

  return (
    <main className="system-home">
      <header className="system-home-header">
        <Link aria-label={t("brand")} className="brand" href="/">
          <span aria-hidden="true" className="brand-mark">
            {t("brand").trim().charAt(0).toUpperCase() || "S"}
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
            {nextLocale === "bn" ? "বাংলা" : "English"}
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
            {stores.map((store) => (
              <li className="system-store-card" key={store.slug}>
                <div>
                  <h3>{store.name}</h3>
                  <p className="system-store-host">{store.hostname}</p>
                </div>
                {store.isPublished ? (
                  <a className="primary-link" href={store.url}>
                    {t("openStorefront")}
                  </a>
                ) : (
                  <p className="system-store-unavailable" role="status">
                    {t("storefrontUnavailable")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="system-store-empty">{t("systemStoreDirectoryEmpty")}</p>
        )}

        {totalPages > 1 ? (
          <nav aria-label={t("systemStorePagination")} className="system-pagination">
            {currentPage > 1 ? (
              <Link href={`/?page=${currentPage - 1}`}>
                {t("previousPage")}
              </Link>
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
