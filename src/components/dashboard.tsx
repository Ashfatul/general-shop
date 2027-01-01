"use client";

import Link from "next/link";
import { appName } from "@/config/app";
import { demoDashboard } from "@/data/demo-workspace";
import { useLocale } from "@/components/locale-provider";
import { DemoMetricGrid } from "@/components/demo-workspace-page";
import { Icon } from "@/components/icon";

export function Dashboard() {
  const { locale, t } = useLocale();
  const maxSales = Math.max(...demoDashboard.sales);

  return (
    <main className="dashboard-page demo-dashboard">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("overview")}</p>
          <h1>{t("welcome")}</h1>
          <p className="page-intro">{t("demoDashboardIntro")}</p>
        </div>
        <span className="demo-data-badge"><span aria-hidden="true">●</span>{t("demoSampleData")}</span>
      </div>

      <div className="demo-data-notice" role="note">
        <strong>{t("demoSampleData")}</strong>
        <span>{t("demoDataDisclaimer")}</span>
      </div>

      <section className="demo-shop-context">
        <span className="demo-store-logo">{appName.slice(0, 1).toUpperCase()}</span>
        <div><strong>{appName}</strong><span>{t("demoShopContext")}</span></div>
        <span className="demo-context-state"><span className="status-dot" />{t("demoShopActive")}</span>
      </section>

      <DemoMetricGrid metrics={demoDashboard.metrics} locale={locale} t={t} />

      <section className="demo-content-grid demo-dashboard-grid">
        <article className="demo-panel">
          <div className="demo-panel-heading">
            <div><h2>{t("demoWeeklySales")}</h2><p>{t("demoWeeklySalesIntro")}</p></div>
            <Link className="text-link" href="/reports">{t("reports")}<Icon name="arrow" /></Link>
          </div>
          <div className="demo-bar-chart dashboard-bar-chart" role="img" aria-label={t("demoWeeklySales")}>
            {demoDashboard.sales.map((value, index) => (
              <div className="demo-bar-column" key={`day-${index + 1}`}>
                <strong>{`BDT ${new Intl.NumberFormat(locale).format(value * 1000)}`}</strong>
                <span className="demo-bar-track"><span style={{ height: `${(value / maxSales) * 100}%` }} /></span>
                <small>{new Intl.NumberFormat(locale).format(index + 1)}</small>
              </div>
            ))}
          </div>
        </article>
        <article className="demo-panel">
          <div className="demo-panel-heading">
            <div><h2>{t("demoRecentActivity")}</h2><p>{t("demoRecentActivityIntro")}</p></div>
          </div>
          <div className="demo-activity-list">
            {demoDashboard.activity.map((activity) => (
              <div className="demo-activity-item" key={activity.id}>
                <span className="demo-activity-dot" />
                <div><strong>{t(activity.title)}</strong><small>{activity.detailLabel ? t(activity.detailLabel) : activity.detail}</small></div>
                <time>{t(activity.time)}</time>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="demo-content-grid demo-dashboard-grid">
        <article className="demo-panel">
          <div className="demo-panel-heading">
            <div><h2>{t("demoLowStockAlerts")}</h2><p>{t("demoLowStockAlertsIntro")}</p></div>
            <Link className="text-link" href="/inventory">{t("inventory")}<Icon name="arrow" /></Link>
          </div>
          <div className="demo-low-stock-list">
            {demoDashboard.lowStock.map((item) => (
              <div className="demo-low-stock-item" key={item.id}>
                <span className="demo-stock-alert">!</span>
                <strong>{t(item.name)}</strong>
                <span>{item.amount}<small>{t("demoOnHand")}</small></span>
                <span>{item.threshold}<small>{t("demoThreshold")}</small></span>
              </div>
            ))}
          </div>
        </article>
        <article className="demo-panel">
          <h2>{t("demoQuickActions")}</h2>
          <p>{t("demoQuickActionsIntro")}</p>
          <div className="demo-quick-actions">
            <Link href="/sell"><Icon name="sell" />{t("demoOpenPos")}</Link>
            <Link href="/products"><Icon name="products" />{t("demoManageProducts")}</Link>
            <Link href="/inventory"><Icon name="inventory" />{t("demoManageStock")}</Link>
            <Link href="/orders"><Icon name="orders" />{t("demoReviewOrders")}</Link>
          </div>
        </article>
      </section>
    </main>
  );
}
