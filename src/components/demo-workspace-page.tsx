"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { appName } from "@/config/app";
import {
  demoBilling,
  demoCustomers,
  demoOrders,
  demoPurchases,
  demoReports,
  demoSettings,
  demoStorefront,
  type DemoMetric,
} from "@/data/demo-workspace";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";
import type { DemoSectionId } from "@/lib/sections";

const pageText: Record<DemoSectionId, { title: MessageKey; intro: MessageKey }> = {
  orders: { title: "orders", intro: "demoOrdersIntro" },
  customers: { title: "customers", intro: "demoCustomersIntro" },
  purchases: { title: "purchases", intro: "demoPurchasesIntro" },
  reports: { title: "reports", intro: "demoReportsIntro" },
  storefront: { title: "storefront", intro: "demoStorefrontIntro" },
  billing: { title: "billing", intro: "demoBillingIntro" },
  settings: { title: "settings", intro: "demoSettingsIntro" },
};

function money(value: number, locale: string) {
  return `BDT ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)}`;
}

export function DemoMetricGrid({ metrics, locale, t }: {
  metrics: readonly DemoMetric[];
  locale: string;
  t: (key: MessageKey) => string;
}) {
  return (
    <div className="demo-metric-grid">
      {metrics.map((metric) => (
        <article className="demo-metric-card" key={metric.label}>
          <span>{t(metric.label)}</span>
          <strong>
            {metric.format === "money"
              ? money(metric.value, locale)
              : metric.format === "percent"
                ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(metric.value)}%`
                : new Intl.NumberFormat(locale).format(metric.value)}
          </strong>
          <small className={`demo-trend is-${metric.trend}`}>
            {metric.trend === "up" ? "+" : metric.trend === "down" ? "−" : ""}
            {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(metric.change)}
            {metric.format === "number" && metric.trend === "neutral" ? "" : "%"}
            <span>{t("demoVsPrevious")}</span>
          </small>
        </article>
      ))}
    </div>
  );
}

function DemoTable({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div aria-label={label} className="demo-table-scroll" role="region" tabIndex={0}>
      <table className="demo-table">{children}</table>
    </div>
  );
}

function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`demo-status is-${tone}`}>{children}</span>;
}

function DemoOrders({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  return (
    <>
      <DemoMetricGrid metrics={demoOrders.metrics} locale={locale} t={t} />
      <section className="demo-content-grid demo-orders-grid">
        <article className="demo-panel">
          <div className="demo-panel-heading">
            <div><h2>{t("demoRecentOrders")}</h2><p>{t("demoOrdersTableIntro")}</p></div>
            <StatusBadge tone="info">{t("demoSampleData")}</StatusBadge>
          </div>
          <DemoTable label={t("demoRecentOrders")}>
            <thead><tr>
              <th>{t("demoOrderId")}</th><th>{t("demoCustomer")}</th><th>{t("demoPlaced")}</th>
              <th>{t("demoChannel")}</th><th>{t("demoTotal")}</th><th>{t("demoStatus")}</th>
            </tr></thead>
            <tbody>{demoOrders.entries.map((order) => (
              <tr key={order.id}>
                <td><strong>{order.id}</strong><small>{new Intl.NumberFormat(locale).format(order.items)} {t("demoItems")}</small></td>
                <td>{t(order.customer)}</td><td>{order.date}</td>
                <td>{t(order.channel === "online" ? "demoOnline" : "demoInStore")}</td>
                <td>{money(order.total, locale)}</td>
                <td><StatusBadge tone={order.status}>{t(`demoStatus${order.status[0].toUpperCase()}${order.status.slice(1)}` as MessageKey)}</StatusBadge></td>
              </tr>
            ))}</tbody>
          </DemoTable>
        </article>
        <aside className="demo-panel demo-attention-panel">
          <h2>{t("demoOrderAttention")}</h2>
          <p>{t("demoOrderAttentionIntro")}</p>
          <div className="demo-attention-count"><strong>6</strong><span>{t("demoOrderAwaiting")}</span></div>
          <div className="demo-mini-row"><span>{t("demoOrderProcessing")}</span><strong>9</strong></div>
          <div className="demo-mini-row"><span>{t("demoReadyForPickup")}</span><strong>3</strong></div>
          <Link className="text-link" href="/sell">{t("demoOpenPos")}</Link>
        </aside>
      </section>
    </>
  );
}

function DemoCustomers({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  return (
    <>
      <DemoMetricGrid metrics={demoCustomers.metrics} locale={locale} t={t} />
      <section className="demo-content-grid demo-customers-grid">
        <article className="demo-panel">
          <div className="demo-panel-heading"><div><h2>{t("demoCustomerDirectory")}</h2><p>{t("demoCustomerDirectoryIntro")}</p></div></div>
          <DemoTable label={t("demoCustomerDirectory")}>
            <thead><tr>
              <th>{t("demoCustomer")}</th><th>{t("demoSegment")}</th><th>{t("demoVisits")}</th>
              <th>{t("demoLifetimeValue")}</th><th>{t("demoLastVisit")}</th>
            </tr></thead>
            <tbody>{demoCustomers.entries.map((customer) => (
              <tr key={customer.id}>
                <td><strong>{t(customer.name)}</strong><small>{customer.id}</small></td>
                <td><StatusBadge tone={customer.segment}>{t(`demoSegment${customer.segment[0].toUpperCase()}${customer.segment.slice(1)}` as MessageKey)}</StatusBadge></td>
                <td>{new Intl.NumberFormat(locale).format(customer.visits)}</td>
                <td>{money(customer.spent, locale)}</td><td>{customer.lastVisit}</td>
              </tr>
            ))}</tbody>
          </DemoTable>
        </article>
        <aside className="demo-panel">
          <h2>{t("demoCustomerSegments")}</h2>
          <p>{t("demoCustomerSegmentsIntro")}</p>
          <div className="demo-segment-list">{demoCustomers.segments.map((segment) => (
            <div className="demo-segment" key={segment.label}>
              <div><span>{t(segment.label)}</span><strong>{new Intl.NumberFormat(locale).format(segment.count)}</strong></div>
              <div className="demo-progress"><span style={{ width: `${segment.share}%` }} /></div>
              <small>{new Intl.NumberFormat(locale).format(segment.share)}%</small>
            </div>
          ))}</div>
        </aside>
      </section>
    </>
  );
}

function DemoPurchases({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  return (
    <>
      <DemoMetricGrid metrics={demoPurchases.metrics} locale={locale} t={t} />
      <section className="demo-panel">
        <div className="demo-panel-heading"><div><h2>{t("demoPurchaseOrders")}</h2><p>{t("demoPurchaseOrdersIntro")}</p></div></div>
        <DemoTable label={t("demoPurchaseOrders")}>
          <thead><tr>
            <th>{t("demoPurchaseOrderId")}</th><th>{t("demoSupplier")}</th><th>{t("demoOrdered")}</th>
            <th>{t("demoExpected")}</th><th>{t("demoTotal")}</th><th>{t("demoReceiving")}</th><th>{t("demoStatus")}</th>
          </tr></thead>
          <tbody>{demoPurchases.entries.map((order) => (
            <tr key={order.id}>
              <td><strong>{order.id}</strong></td><td>{t(order.supplier)}</td><td>{order.ordered}</td>
              <td>{order.expected}</td><td>{money(order.total, locale)}</td>
              <td><div className="demo-table-progress"><span style={{ width: `${order.received}%` }} /></div><small>{order.received}%</small></td>
              <td><StatusBadge tone={order.status}>{t(`demoPurchase${order.status[0].toUpperCase()}${order.status.slice(1)}` as MessageKey)}</StatusBadge></td>
            </tr>
          ))}</tbody>
        </DemoTable>
      </section>
      <section className="demo-panel">
        <div className="demo-panel-heading"><div><h2>{t("demoSuppliers")}</h2><p>{t("demoSuppliersIntro")}</p></div></div>
        <div className="demo-supplier-grid">{demoPurchases.suppliers.map((supplier) => (
          <article className="demo-supplier-card" key={supplier.name}>
            <span className="demo-supplier-mark">{t(supplier.name).slice(0, 1)}</span>
            <div><strong>{t(supplier.name)}</strong><small>{t(supplier.contact)}</small></div>
            <StatusBadge tone={supplier.status}>{t(supplier.status === "active" ? "demoSupplierActive" : "demoSupplierReview")}</StatusBadge>
            <span className="demo-supplier-balance">{money(supplier.balance, locale)}</span>
          </article>
        ))}</div>
      </section>
    </>
  );
}

function DemoReports({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  const maxSales = Math.max(...demoReports.sales);
  return (
    <>
      <DemoMetricGrid metrics={demoReports.metrics} locale={locale} t={t} />
      <section className="demo-content-grid demo-reports-grid">
        <article className="demo-panel">
          <div className="demo-panel-heading"><div><h2>{t("demoSalesTrend")}</h2><p>{t("demoSalesTrendIntro")}</p></div><StatusBadge tone="info">{t("demoLastSevenDays")}</StatusBadge></div>
          <div className="demo-bar-chart" role="img" aria-label={t("demoSalesTrend")}>
            {demoReports.sales.map((value, index) => (
              <div className="demo-bar-column" key={`day-${index + 1}`}>
                <strong>{money(value * 1000, locale)}</strong>
                <span className="demo-bar-track"><span style={{ height: `${(value / maxSales) * 100}%` }} /></span>
                <small>{new Intl.NumberFormat(locale).format(index + 1)}</small>
              </div>
            ))}
          </div>
        </article>
        <article className="demo-panel">
          <h2>{t("demoTopProducts")}</h2><p>{t("demoTopProductsIntro")}</p>
          <div className="demo-ranked-list">{demoReports.topProducts.map((product, index) => (
            <div className="demo-ranked-item" key={product.label}>
              <span className="demo-rank">{String(index + 1).padStart(2, "0")}</span>
              <div><strong>{t(product.label)}</strong><small>{new Intl.NumberFormat(locale).format(product.sales)} {t("demoUnitsSold")}</small></div>
              <b>{money(product.revenue, locale)}</b>
            </div>
          ))}</div>
        </article>
      </section>
      <section className="demo-panel">
        <div className="demo-panel-heading"><div><h2>{t("demoPaymentMix")}</h2><p>{t("demoPaymentMixIntro")}</p></div></div>
        <div className="demo-payment-mix">{demoReports.tenders.map((tender) => (
          <div className="demo-payment-item" key={tender.label}>
            <div><span>{t(tender.label)}</span><strong>{tender.share}%</strong></div>
            <div className="demo-progress"><span style={{ width: `${tender.share}%` }} /></div>
          </div>
        ))}</div>
      </section>
    </>
  );
}

function DemoStorefront({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  return (
    <>
      <section className="demo-storefront-summary">
        <div><span className="demo-store-logo">{appName.slice(0, 1).toUpperCase()}</span><div><h2>{appName}</h2><p>{t("demoStorefrontUrl")}</p></div></div>
        <StatusBadge tone="warning">{t("demoDraftPreview")}</StatusBadge>
      </section>
      <section className="demo-content-grid demo-storefront-grid">
        <article className="demo-panel demo-store-preview">
          <div className="demo-store-hero">
            <span>{t("demoStorefrontLabel")}</span><h2>{appName}</h2><p>{t("demoStorefrontHeroText")}</p>
            <span className="demo-store-button">{t("demoBrowseProducts")}</span>
          </div>
          <div className="demo-panel-heading"><div><h3>{t("demoCatalogPreview")}</h3></div><StatusBadge tone="info">{t("demoSampleData")}</StatusBadge></div>
          <div className="demo-store-product-grid">{demoStorefront.products.map((product, index) => (
            <article className="demo-store-product" key={product.name}>
              <div className={`demo-product-art art-${index + 1}`}><span>{t(product.badge)}</span><strong>{t(product.name).slice(0, 1)}</strong></div>
              <strong>{t(product.name)}</strong><span>{money(product.price, locale)}</span>
            </article>
          ))}</div>
        </article>
        <aside className="demo-panel">
          <h2>{t("demoPublishReadiness")}</h2><p>{t("demoPublishReadinessIntro")}</p>
          <div className="demo-check-list">{demoStorefront.checklist.map((item) => (
            <div className="demo-check-row" key={item.label}>
              <span className={item.complete ? "demo-check is-complete" : "demo-check"}>{item.complete ? "✓" : "·"}</span>
              <span>{t(item.label)}</span>
              <StatusBadge tone={item.complete ? "success" : "warning"}>{t(item.complete ? "demoComplete" : "demoSetupNeeded")}</StatusBadge>
            </div>
          ))}</div>
          <p className="demo-inline-note">{t("demoStorefrontNote")}</p>
        </aside>
      </section>
    </>
  );
}

function DemoBilling({ locale, t }: { locale: string; t: (key: MessageKey) => string }) {
  return (
    <>
      <DemoMetricGrid metrics={demoBilling.metrics} locale={locale} t={t} />
      <section className="demo-plan-card">
        <div><span>{t("demoCurrentPlan")}</span><h2>{t("demoPlanName")}</h2><p>{t("demoPlanDescription")}</p></div>
        <div><strong>{money(1200, locale)}</strong><span>{t("demoPerMonth")}</span></div>
        <StatusBadge tone="success">{t("demoPlanActive")}</StatusBadge>
      </section>
      <section className="demo-panel">
        <div className="demo-panel-heading"><div><h2>{t("demoInvoiceHistory")}</h2><p>{t("demoInvoiceHistoryIntro")}</p></div></div>
        <DemoTable label={t("demoInvoiceHistory")}>
          <thead><tr><th>{t("demoInvoice")}</th><th>{t("demoPeriod")}</th><th>{t("demoIssued")}</th><th>{t("demoDueDate")}</th><th>{t("demoTotal")}</th><th>{t("demoStatus")}</th></tr></thead>
          <tbody>{demoBilling.invoices.map((invoice) => (
            <tr key={invoice.id}>
              <td><strong>{invoice.id}</strong></td><td>{invoice.period}</td><td>{invoice.issued}</td><td>{invoice.due}</td>
              <td>{money(invoice.amount, locale)}</td>
              <td><StatusBadge tone={invoice.status}>{t(invoice.status === "paid" ? "demoInvoicePaid" : "demoInvoiceDue")}</StatusBadge></td>
            </tr>
          ))}</tbody>
        </DemoTable>
      </section>
      <p className="demo-inline-note">{t("demoBillingNote")}</p>
    </>
  );
}

function DemoSettings({ t }: { t: (key: MessageKey) => string }) {
  return (
    <div className="demo-settings-grid">
      {demoSettings.map((group) => (
        <section className="demo-panel demo-settings-panel" key={group.title}>
          <h2>{t(group.title)}</h2>
          {group.fields.map((field) => (
            <label className="demo-setting-field" key={field.label}>
              <span>{t(field.label)}</span>
              <input
                disabled
                readOnly
                value={field.value === "demoConfiguredFromAppName" ? appName : t(field.value)}
              />
            </label>
          ))}
          <p className="demo-inline-note">{t("demoSettingsReadOnly")}</p>
        </section>
      ))}
    </div>
  );
}

export function DemoWorkspacePage({ section }: { section: DemoSectionId }) {
  const { locale, t } = useLocale();

  return (
    <main className="module-page demo-workspace-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("overview")}</p>
          <h1>{t(pageText[section].title)}</h1>
          <p className="page-intro">{t(pageText[section].intro)}</p>
        </div>
        <span className="demo-data-badge"><span aria-hidden="true">●</span>{t("demoSampleData")}</span>
      </div>
      <div className="demo-data-notice" role="note">
        <strong>{t("demoSampleData")}</strong>
        <span>{t("demoDataDisclaimer")}</span>
      </div>
      {section === "orders" && <DemoOrders locale={locale} t={t} />}
      {section === "customers" && <DemoCustomers locale={locale} t={t} />}
      {section === "purchases" && <DemoPurchases locale={locale} t={t} />}
      {section === "reports" && <DemoReports locale={locale} t={t} />}
      {section === "storefront" && <DemoStorefront locale={locale} t={t} />}
      {section === "billing" && <DemoBilling locale={locale} t={t} />}
      {section === "settings" && <DemoSettings t={t} />}
    </main>
  );
}
