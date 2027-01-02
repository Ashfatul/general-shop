"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SearchableSelect,
  Skeleton,
  SkeletonCards,
  SkeletonTable,
  formatMinor,
  statusTone,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import {
  exportExcelSmart,
  exportPdf,
  type ExportColumn,
} from "@/lib/export";

type ShopOption = { id: string; name: string };

type Plan = {
  id: string;
  planCode: string;
  version: number;
  name: string;
  priceMinor: string;
  currency: string;
  interval: string;
};

type Invoice = {
  id: string;
  invoiceNumber: string;
  status: string;
  currency: string;
  totalMinor: string;
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
};

type BillingData = {
  subscription: {
    id: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    paidThroughAt: string | null;
    cancelAtPeriodEnd: boolean;
    plan: Plan;
  } | null;
  invoices: Invoice[];
  plans: Plan[];
};

function formatDate(value: string | null, locale: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value));
}

export function BillingManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/billing`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as BillingData & {
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(
          result.error?.message ??
            (isBn ? "বিলিং তথ্য লোড করা যায়নি।" : "Could not load billing."),
        );
        return;
      }
      setData(result);
    } catch {
      setError(isBn ? "বিলিং তথ্য লোড করা যায়নি।" : "Could not load billing.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const invoiceColumns: ExportColumn<Invoice>[] = useMemo(
    () => [
      { header: "Invoice", value: (row) => row.invoiceNumber },
      { header: "Status", value: (row) => row.status },
      { header: "Total", value: (row) => formatMinor(row.totalMinor, row.currency) },
      { header: "Issued", value: (row) => formatDate(row.issuedAt, "en-US") },
      { header: "Due", value: (row) => formatDate(row.dueAt, "en-US") },
      { header: "Paid", value: (row) => formatDate(row.paidAt, "en-US") },
    ],
    [],
  );

  function exportInvoicesExcel() {
    if (!data) return;
    void exportExcelSmart(
      `invoices-${shopId}`,
      invoiceColumns,
      data.invoices,
      "Invoices",
    );
  }

  function exportInvoicesPdf() {
    if (!data) return;
    void exportPdf({
      filename: `invoices-${shopId}`,
      title: isBn ? "ইনভয়েস ইতিহাস" : "Invoice history",
      subtitle: data.subscription?.plan.name,
      columns: invoiceColumns,
      rows: data.invoices,
    });
  }

  if (shops.length === 0) {
    return (
      <section className="page-stack">
        <PageHeader
          eyebrow={isBn ? "বিলিং" : "Billing"}
          title={isBn ? "বিলিং ও সাবস্ক্রিপশন" : "Billing & Subscriptions"}
          subtitle={
            isBn
              ? "আপনার সাবস্ক্রিপশন প্ল্যান ও ইনভয়েস এখানে দেখুন।"
              : "View your subscription plan and invoice history."
          }
        />
        <div className="panel">
          <EmptyState
            icon="store"
            title={isBn ? "কোনো সক্রিয় স্টোর নেই" : "No active store yet"}
            description={
              isBn
                ? "বিলিং দেখতে প্রথমে একটি স্টোর তৈরি করুন।"
                : "Create a store first to view billing."
            }
            action={
              <Link className="primary-button" href="/onboarding">
                <Icon className="button-icon" name="plus" />
                <span>{isBn ? "স্টোর তৈরি করুন" : "Create store"}</span>
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  const subscription = data?.subscription ?? null;
  const invoices = data?.invoices ?? [];
  const plans = data?.plans ?? [];
  const paidTotal = invoices
    .filter((invoice) => invoice.status === "PAID")
    .reduce((sum, invoice) => sum + BigInt(invoice.totalMinor), BigInt(0));

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "বিলিং" : "Billing"}
        title={isBn ? "বিলিং ও সাবস্ক্রিপশন" : "Billing & Subscriptions"}
        subtitle={
          isBn
            ? "বর্তমান সাবস্ক্রিপশন প্ল্যান, পেমেন্ট ইতিহাস ও উপলব্ধ প্ল্যান এক জায়গায় দেখুন।"
            : "Review your current subscription, payment history, and available plans."
        }
        actions={
          shops.length > 1 ? (
            <SearchableSelect
              onChange={selectShop}
              options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
              value={shopId}
            />
          ) : null
        }
      />

      {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

      {loading && !data ? (
        <>
          <SkeletonCards count={4} />
          <div className="panel">
            <Skeleton height={18} width="30%" />
            <div className="settings-skeleton">
              <Skeleton height={60} width="100%" radius={12} />
              <Skeleton height={60} width="100%" radius={12} />
              <Skeleton height={60} width="100%" radius={12} />
            </div>
          </div>
          <div className="panel">
            <SkeletonTable columns={5} rows={5} />
          </div>
        </>
      ) : data ? (
        <>
          <div className="stat-grid">
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">{isBn ? "বর্তমান প্ল্যান" : "Current plan"}</span>
                <span className="stat-icon is-primary">
                  <Icon name="billing" />
                </span>
              </div>
              <strong className="stat-value">{subscription?.plan.name ?? (isBn ? "প্ল্যান নেই" : "No plan")}</strong>
              <span className="stat-meta">
                {subscription
                  ? `${formatMinor(subscription.plan.priceMinor, subscription.plan.currency, locale === "bn" ? "bn-BD" : "en-US")} / ${subscription.plan.interval.toLowerCase()}`
                  : isBn
                    ? "সাবস্ক্রিপশন নির্ধারিত হয়নি"
                    : "Not assigned yet"}
              </span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">{isBn ? "সাবস্ক্রিপশন অবস্থা" : "Subscription status"}</span>
                <span className="stat-icon is-info">
                  <Icon name="shield" />
                </span>
              </div>
              <div className="stat-value stat-value-badge">
                <Badge tone={subscription ? statusTone(subscription.status) : "neutral"}>
                  {subscription?.status ?? "NONE"}
                </Badge>
              </div>
              <span className="stat-meta">
                {subscription
                  ? `${formatDate(subscription.currentPeriodStart, locale)} → ${formatDate(subscription.currentPeriodEnd, locale)}`
                  : isBn
                    ? "কোনো সক্রিয় সময়কাল নেই"
                    : "No active period"}
              </span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">{isBn ? "মোট ইনভয়েস" : "Total invoices"}</span>
                <span className="stat-icon is-warning">
                  <Icon name="file" />
                </span>
              </div>
              <strong className="stat-value">{invoices.length}</strong>
              <span className="stat-meta">
                {isBn ? "সব সময়ের ইনভয়েস" : "All-time invoices issued"}
              </span>
            </article>
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">{isBn ? "পরিশোধিত মোট" : "Total paid"}</span>
                <span className="stat-icon is-success">
                  <Icon name="wallet" />
                </span>
              </div>
              <strong className="stat-value">
                {formatMinor(
                  paidTotal,
                  subscription?.plan.currency ?? plans[0]?.currency ?? "BDT",
                  locale === "bn" ? "bn-BD" : "en-US",
                )}
              </strong>
              <span className="stat-meta">
                {invoices.filter((invoice) => invoice.status === "PAID").length}{" "}
                {isBn ? "পরিশোধিত ইনভয়েস" : "paid invoice(s)"}
              </span>
            </article>
          </div>

          <div className="panel">
            <div className="settings-panel-head">
              <div>
                <h3>{isBn ? "বর্তমান সাবস্ক্রিপশন" : "Current subscription"}</h3>
                <p>
                  {isBn
                    ? "আপনার স্টোরের জন্য নির্ধারিত প্ল্যান ও বিলিং সময়কাল।"
                    : "The plan and billing period assigned to this store."}
                </p>
              </div>
              {subscription?.cancelAtPeriodEnd ? (
                <Badge tone="warning">
                  {isBn ? "মেয়াদ শেষে বাতিল" : "Cancels at period end"}
                </Badge>
              ) : null}
            </div>
            {subscription ? (
              <div className="billing-subscription-card">
                <div>
                  <span className="eyebrow">{isBn ? "প্ল্যান" : "Plan"}</span>
                  <h4>{subscription.plan.name}</h4>
                  <p>
                    {formatMinor(
                      subscription.plan.priceMinor,
                      subscription.plan.currency,
                      locale === "bn" ? "bn-BD" : "en-US",
                    )}{" "}
                    / {subscription.plan.interval.toLowerCase()}
                  </p>
                </div>
                <div className="billing-period-grid">
                  <div>
                    <span>{isBn ? "শুরু" : "Started"}</span>
                    <strong>{formatDate(subscription.currentPeriodStart, locale)}</strong>
                  </div>
                  <div>
                    <span>{isBn ? "মেয়াদ শেষ" : "Period ends"}</span>
                    <strong>{formatDate(subscription.currentPeriodEnd, locale)}</strong>
                  </div>
                  <div>
                    <span>{isBn ? "পরিশোধিত" : "Paid through"}</span>
                    <strong>{formatDate(subscription.paidThroughAt, locale)}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                icon="billing"
                title={isBn ? "কোনো সক্রিয় সাবস্ক্রিপশন নেই" : "No active subscription"}
                description={
                  isBn
                    ? "এই স্টোরের জন্য এখনো কোনো প্ল্যান নির্ধারণ করা হয়নি।"
                    : "No plan has been assigned to this store yet."}
              />
            )}
          </div>

          <div className="panel">
            <div className="settings-panel-head">
              <div>
                <h3>{isBn ? "ইনভয়েস ইতিহাস" : "Invoice history"}</h3>
                <p>
                  {isBn
                    ? "সব ইনভয়েস দেখুন এবং Excel বা PDF হিসেবে ডাউনলোড করুন।"
                    : "Review every invoice and download them as Excel or PDF."}
                </p>
              </div>
              <div className="page-heading-actions">
                <Button
                  disabled={invoices.length === 0}
                  icon="download"
                  onClick={exportInvoicesExcel}
                  variant="secondary"
                >
                  Excel
                </Button>
                <Button
                  disabled={invoices.length === 0}
                  icon="download"
                  onClick={exportInvoicesPdf}
                  variant="secondary"
                >
                  PDF
                </Button>
              </div>
            </div>
            {invoices.length === 0 ? (
              <EmptyState
                icon="file"
                title={isBn ? "কোনো ইনভয়েস নেই" : "No invoices yet"}
                description={
                  isBn
                    ? "ইনভয়েস তৈরি হলে এখানে দেখা যাবে।"
                    : "Invoices will appear here once they are issued."}
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isBn ? "ইনভয়েস" : "Invoice"}</th>
                      <th>{isBn ? "অবস্থা" : "Status"}</th>
                      <th className="cell-right">{isBn ? "মোট" : "Total"}</th>
                      <th>{isBn ? "ইস্যু" : "Issued"}</th>
                      <th>{isBn ? "বকেয়া" : "Due"}</th>
                      <th>{isBn ? "পরিশোধিত" : "Paid"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td className="cell-strong">{invoice.invoiceNumber}</td>
                        <td>
                          <Badge tone={statusTone(invoice.status)}>{invoice.status}</Badge>
                        </td>
                        <td className="cell-right">
                          {formatMinor(
                            invoice.totalMinor,
                            invoice.currency,
                            locale === "bn" ? "bn-BD" : "en-US",
                          )}
                        </td>
                        <td>{formatDate(invoice.issuedAt, locale)}</td>
                        <td>{formatDate(invoice.dueAt, locale)}</td>
                        <td>{formatDate(invoice.paidAt, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {plans.length > 0 ? (
            <div className="panel">
              <div className="settings-panel-head">
                <div>
                  <h3>{isBn ? "উপলব্ধ প্ল্যান" : "Available plans"}</h3>
                  <p>
                    {isBn
                      ? "প্ল্যাটফর্মে উপলব্ধ সব সাবস্ক্রিপশন প্ল্যান।"
                      : "Subscription plans available on the platform."}
                  </p>
                </div>
              </div>
              <div className="plan-grid">
                {plans.map((plan) => {
                  const current = subscription?.plan.id === plan.id;
                  return (
                    <article
                      className={`plan-card${current ? " is-current" : ""}`}
                      key={plan.id}
                    >
                      <div className="plan-card-head">
                        <div>
                          <h4>{plan.name}</h4>
                          <code>{plan.planCode}</code>
                        </div>
                        {current ? (
                          <Badge tone="success">{isBn ? "চলমান" : "Current"}</Badge>
                        ) : null}
                      </div>
                      <div className="plan-price">
                        <strong>
                          {formatMinor(
                            plan.priceMinor,
                            plan.currency,
                            locale === "bn" ? "bn-BD" : "en-US",
                          )}
                        </strong>
                        <span>/ {plan.interval.toLowerCase()}</span>
                      </div>
                      <span className="field-help">
                        {isBn ? `ভার্সন ${plan.version}` : `Version ${plan.version}`}
                      </span>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
