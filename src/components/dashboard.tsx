"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Icon } from "@/components/icon";

export function Dashboard() {
  const { t } = useLocale();

  return (
    <main className="dashboard-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("overview")}</p>
          <h1>{t("welcome")}</h1>
          <p className="page-intro">{t("welcomeText")}</p>
        </div>
        <span className="phase-badge">
          <span className="status-dot" />
          {t("foundationPreview")}
        </span>
      </div>

      <section aria-labelledby="workspace-state" className="notice-card">
        <span aria-hidden="true" className="notice-icon">
          <Icon name="spark" />
        </span>
        <div>
          <h2 id="workspace-state">{t("noShopData")}</h2>
          <p>{t("noShopDataText")}</p>
        </div>
      </section>

      <Link className="primary-link dashboard-create-store" href="/onboarding">
        {t("createStoreButton")}
        <Icon name="arrow" />
      </Link>

      <section aria-labelledby="setup-progress" className="progress-section">
        <div className="section-heading">
          <div>
            <h2 id="setup-progress">{t("setupProgress")}</h2>
            <p>{t("setupProgressText")}</p>
          </div>
          <span className="phase-badge phase-badge-muted">{t("inProgress")}</span>
        </div>

        <div className="journey-list">
          <article className="journey-item">
            <span className="journey-number">01</span>
            <div className="journey-copy">
              <h3>{t("accountSetup")}</h3>
              <p>{t("accountSetupText")}</p>
            </div>
            <span className="journey-state">
              <Icon name="clock" />
              {t("inProgress")}
            </span>
          </article>
          <article className="journey-item">
            <span className="journey-number">02</span>
            <div className="journey-copy">
              <h3>{t("shopCatalog")}</h3>
              <p>{t("shopCatalogText")}</p>
            </div>
            <span className="journey-state">
              <Icon name="clock" />
              {t("inProgress")}
            </span>
          </article>
          <article className="journey-item">
            <span className="journey-number">03</span>
            <div className="journey-copy">
              <h3>{t("reviewAndBilling")}</h3>
              <p>{t("reviewAndBillingText")}</p>
            </div>
            <span className="journey-state">
              <Icon name="clock" />
              {t("planned")}
            </span>
          </article>
          <article className="journey-item">
            <span className="journey-number">04</span>
            <div className="journey-copy">
              <h3>{t("pointOfSale")}</h3>
              <p>{t("pointOfSaleText")}</p>
            </div>
            <span className="journey-state">
              <Icon name="clock" />
              {t("planned")}
            </span>
          </article>
        </div>
      </section>

      <section aria-labelledby="data-readiness" className="readiness-card">
        <span className="readiness-icon" aria-hidden="true">
          <Icon name="check" />
        </span>
        <div className="readiness-copy">
          <h2 id="data-readiness">{t("readiness")}</h2>
          <p>{t("readinessText")}</p>
        </div>
        <Link className="text-link" href="/settings">
          {t("settings")}
          <Icon name="arrow" />
        </Link>
      </section>
    </main>
  );
}
