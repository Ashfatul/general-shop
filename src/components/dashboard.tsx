"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  EmptyState,
  PageHeader,
  SkeletonCards,
  SkeletonTable,
  formatMinor,
  statusTone,
} from "@/components/ui";
import { useActiveShopId, useWorkspace } from "@/components/workspace-provider";

type ReportsData = {
  currency: string;
  summary: {
    salesCount: number;
    subtotalMinor: string;
    taxMinor: string;
    totalMinor: string;
    activeProductCount: number;
    lowStockCount: number;
    customerCount?: number;
    purchaseCount?: number;
    purchaseTotalMinor?: string;
  };
  monthly?: {
    month: string;
    salesCount: number;
    salesTotalMinor: string;
    salesTaxMinor: string;
    purchaseCount: number;
    purchaseTotalMinor: string;
  }[];
  paymentMix: {
    method: string;
    status: string;
    count: number;
    amountMinor: string;
  }[];
  topProducts: {
    productName: string;
    variantLabel: string;
    quantity: string;
    lineTotalMinor: string;
  }[];
};

type SaleItem = {
  id: string;
  receiptNumber: string;
  businessDate: string;
  totalMinor: string;
  status: string;
  lines?: { id: string }[];
};

const methodLabels: Record<string, { en: string; bn: string }> = {
  CASH: { en: "Cash", bn: "নগদ" },
  MFS_MANUAL: { en: "Mobile banking", bn: "মোবাইল ব্যাংকিং" },
  BANK_TRANSFER_MANUAL: { en: "Bank transfer", bn: "ব্যাংক ট্রান্সফার" },
  CARD_EXTERNAL: { en: "Card", bn: "কার্ড" },
  OTHER: { en: "Other", bn: "অন্যান্য" },
};

export function Dashboard() {
  const { locale } = useLocale();
  const { account } = useWorkspace();
  const isBn = locale === "bn";
  const stores = account?.stores ?? [];
  const [shopId] = useActiveShopId(stores);
  const activeShop = stores.find((store) => store.id === shopId) ?? stores[0] ?? null;
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [platformCounts, setPlatformCounts] = useState<{
    stores: number;
    pending: number;
  } | null>(null);

  const isSuperAdmin = Boolean(account?.platformRoles.includes("SUPER_ADMIN"));
  const role = activeShop?.role ?? (isSuperAdmin ? "Super Admin" : "Staff");

  useEffect(() => {
    if (!isSuperAdmin) return;
    const controller = new AbortController();
    async function loadPlatform() {
      try {
        const response = await fetch("/api/v1/platform/stores?limit=100", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const result = (await response.json()) as {
          stores?: { reviewStatus: string; serviceStatus: string }[];
        };
        const list = result.stores ?? [];
        setPlatformCounts({
          stores: list.length,
          pending: list.filter((store) => store.reviewStatus === "PENDING").length,
        });
      } catch {
        // ignore platform summary failures
      }
    }
    void loadPlatform();
    return () => controller.abort();
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [reportsRes, salesRes] = await Promise.all([
          fetch(`/api/v1/shops/${shopId}/reports?months=6`, {
            cache: "no-store",
            signal: controller.signal,
          }),
          fetch(`/api/v1/shops/${shopId}/sales?limit=6`, {
            cache: "no-store",
            signal: controller.signal,
          }),
        ]);
        if (reportsRes.ok) setReports((await reportsRes.json()) as ReportsData);
        if (salesRes.ok) {
          const payload = (await salesRes.json()) as { sales?: SaleItem[] };
          setSales(payload.sales ?? []);
        }
        if (!reportsRes.ok && !salesRes.ok) {
          setError(
            isBn
              ? "ড্যাশবোর্ড ডেটা লোড করা যায়নি।"
              : "Could not load dashboard data.",
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "ড্যাশবোর্ড লোড করা যায়নি।" : "Could not load dashboard.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [shopId, isBn]);

  const monthly = useMemo(() => {
    const list = reports?.monthly ?? [];
    const max = Math.max(
      1,
      ...list.map((entry) => Number(entry.salesTotalMinor)),
    );
    return list.map((entry) => ({
      ...entry,
      height: Math.max(4, Math.round((Number(entry.salesTotalMinor) / max) * 100)),
    }));
  }, [reports?.monthly]);

  const paymentSummary = useMemo(() => {
    const totals = new Map<string, { count: number; amount: bigint }>();
    for (const entry of reports?.paymentMix ?? []) {
      if (entry.status === "REJECTED") continue;
      const current = totals.get(entry.method) ?? { count: 0, amount: BigInt(0) };
      current.count += entry.count;
      current.amount += BigInt(entry.amountMinor || "0");
      totals.set(entry.method, current);
    }
    const grandTotal = [...totals.values()].reduce(
      (sum, item) => sum + item.amount,
      BigInt(0),
    );
    return [...totals.entries()].map(([method, value]) => ({
      method,
      count: value.count,
      amountMinor: value.amount.toString(),
      share:
        grandTotal > BigInt(0)
          ? Number((value.amount * BigInt(100)) / grandTotal)
          : 0,
    }));
  }, [reports?.paymentMix]);

  const currency = reports?.currency ?? activeShop?.currency ?? "BDT";
  const isOwner = role === "Owner";

  const stats: {
    label: string;
    value: string;
    meta?: string;
    icon: IconName;
    tone: "primary" | "success" | "warning" | "info";
  }[] = reports
    ? [
        {
          label: isBn ? "মোট বিক্রয়" : "Total sales",
          value: formatMinor(reports.summary.totalMinor, currency, isBn ? "bn-BD" : "en-US"),
          meta: `${reports.summary.salesCount} ${isBn ? "রসিদ" : "receipts"}`,
          icon: "sell",
          tone: "primary",
        },
        {
          label: isBn ? "সংগৃহীত ট্যাক্স" : "Tax collected",
          value: formatMinor(reports.summary.taxMinor, currency, isBn ? "bn-BD" : "en-US"),
          meta: isOwner
            ? `${isBn ? "নিট" : "Net"} ${formatMinor(
                reports.summary.subtotalMinor,
                currency,
                isBn ? "bn-BD" : "en-US",
              )}`
            : isBn
              ? "রিয়েল-টাইম"
              : "Live",
          icon: "wallet",
          tone: "info",
        },
        {
          label: isBn ? "সক্রিয় পণ্য" : "Active products",
          value: String(reports.summary.activeProductCount),
          meta: isOwner
            ? `${isBn ? "কম স্টক" : "Low stock"} ${reports.summary.lowStockCount}`
            : undefined,
          icon: "products",
          tone: "success",
        },
        {
          label: isOwner
            ? isBn
              ? "গ্রাহক"
              : "Customers"
            : isBn
              ? "কম স্টক"
              : "Low stock",
          value: String(
            isOwner
              ? reports.summary.customerCount ?? 0
              : reports.summary.lowStockCount,
          ),
          meta: isOwner
            ? `${isBn ? "ক্রয়" : "Purchases"} ${reports.summary.purchaseCount ?? 0}`
            : isBn
              ? "পুনরায় স্টক করুন"
              : "Restock soon",
          icon: isOwner ? "customers" : "alert",
          tone: "warning",
        },
      ]
    : [];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "ড্যাশবোর্ড" : "Dashboard"}
        title={activeShop ? activeShop.name : isBn ? "স্বাগতম" : "Welcome"}
        subtitle={
          activeShop
            ? isBn
              ? `${role} ভিউ · রিয়েল-টাইম স্টোর সারসংক্ষেপ`
              : `${role} view · Live store performance`
            : isBn
              ? "কোনো সক্রিয় স্টোর নেই।"
              : "No active store yet."
        }
        actions={
          <>
            {stores.length > 0 ? (
              <Link className="primary-button" href="/sell">
                <Icon className="button-icon" name="sell" />
                <span>{isBn ? "বিক্রয় শুরু" : "Open POS"}</span>
              </Link>
            ) : null}
            {isSuperAdmin ? (
              <Link className="secondary-button" href="/platform/stores">
                <Icon className="button-icon" name="store" />
                <span>{isBn ? "প্ল্যাটফর্ম স্টোর" : "Platform stores"}</span>
              </Link>
            ) : null}
          </>
        }
      />

      {isSuperAdmin && platformCounts ? (
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-icon is-primary">
                <Icon name="store" />
              </span>
              <span className="stat-label">{isBn ? "মোট স্টোর" : "Total stores"}</span>
            </div>
            <strong className="stat-value">{platformCounts.stores}</strong>
            <span className="stat-meta">
              {isBn ? "প্ল্যাটফর্ম জুড়ে" : "Across the platform"}
            </span>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-icon is-warning">
                <Icon name="clock" />
              </span>
              <span className="stat-label">
                {isBn ? "পর্যালোচনা অপেক্ষমাণ" : "Pending review"}
              </span>
            </div>
            <strong className="stat-value">{platformCounts.pending}</strong>
            <span className="stat-meta">
              {isBn ? "স্টোর অনুমোদন" : "Store approvals"}
            </span>
          </div>
        </div>
      ) : null}

      {!activeShop && !loading ? (
        <div className="panel">
          <EmptyState
            icon="store"
            title={
              isBn
                ? "কোনো সক্রিয় স্টোর নেই"
                : "No active store associated with your account"
            }
            description={
              isSuperAdmin
                ? isBn
                  ? "নতুন স্টোর তৈরি করুন অথবা প্ল্যাটফর্ম স্টোর তালিকা দেখুন।"
                  : "Create a new store or manage existing stores from the platform directory."
                : isBn
                  ? "স্টোর অ্যাডমিনের কাছে আপনার অ্যাক্সেস চান।"
                  : "Ask a store owner or platform super admin to add you to a store."
            }
            action={
              isSuperAdmin ? (
                <Link className="primary-button" href="/onboarding">
                  <Icon className="button-icon" name="plus" />
                  <span>{isBn ? "স্টোর তৈরি করুন" : "Create store"}</span>
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {loading && activeShop ? (
        <>
          <SkeletonCards count={4} />
          <div className="panel">
            <SkeletonTable rows={5} columns={5} />
          </div>
        </>
      ) : null}

      {!loading && activeShop && reports ? (
        <>
          <div className="stat-grid">
            {stats.map((stat) => (
              <div className="stat-card" key={stat.label}>
                <div className="stat-card-top">
                  <span className={`stat-icon is-${stat.tone}`}>
                    <Icon name={stat.icon} />
                  </span>
                  <span className="stat-label">{stat.label}</span>
                </div>
                <strong className="stat-value">{stat.value}</strong>
                {stat.meta ? <span className="stat-meta">{stat.meta}</span> : null}
              </div>
            ))}
          </div>

          <div className="chart-grid">
            <div className="panel chart-card">
              <div className="chart-card-head">
                <div>
                  <h2>{isBn ? "মাসিক বিক্রয় প্রবণতা" : "Monthly sales trend"}</h2>
                  <p>
                    {isBn
                      ? "শেষ ৬ মাসের মোট বিক্রয়"
                      : "Gross sales across the last 6 months"}
                  </p>
                </div>
                <Link className="secondary-button" href="/reports">
                  <Icon className="button-icon" name="reports" />
                  <span>{isBn ? "বিস্তারিত" : "Full report"}</span>
                </Link>
              </div>
              {monthly.length === 0 ? (
                <EmptyState
                  icon="chart"
                  title={isBn ? "কোনো বিক্রয় তথ্য নেই" : "No sales data yet"}
                />
              ) : (
                <div className="bar-chart" role="img" aria-label={isBn ? "মাসিক বিক্রয় চার্ট" : "Monthly sales chart"}>
                  {monthly.map((entry) => (
                    <div className="bar-chart-col" key={entry.month}>
                      <span className="bar-chart-value">
                        {formatMinor(entry.salesTotalMinor, currency, isBn ? "bn-BD" : "en-US")}
                      </span>
                      <div className="bar-chart-track">
                        <div
                          className="bar-chart-fill"
                          style={{ height: `${entry.height}%` }}
                          title={`${entry.month}: ${entry.salesCount} sales`}
                        />
                      </div>
                      <span className="bar-chart-label">
                        {new Date(`${entry.month}-01T00:00:00Z`).toLocaleDateString(
                          isBn ? "bn-BD" : "en-US",
                          { month: "short", timeZone: "UTC" },
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel">
              <div className="chart-card-head">
                <div>
                  <h2>{isBn ? "পেমেন্ট মিশ্রণ" : "Payment mix"}</h2>
                  <p>
                    {isBn
                      ? "পদ্ধতি অনুযায়ী সংগৃহীত পরিমাণ"
                      : "Collected amount by tender method"}
                  </p>
                </div>
              </div>
              {paymentSummary.length === 0 ? (
                <EmptyState
                  icon="wallet"
                  title={isBn ? "কোনো পেমেন্ট নেই" : "No payments recorded yet"}
                />
              ) : (
                <div className="donut-legend">
                  {paymentSummary.map((entry) => {
                    const label = methodLabels[entry.method] ?? {
                      en: entry.method,
                      bn: entry.method,
                    };
                    return (
                      <div className="donut-legend-row" key={entry.method} style={{ gap: "12px" }}>
                        <span className={`donut-swatch is-${entry.method.toLowerCase()}`} />
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                          <strong>{isBn ? label.bn : label.en}</strong>
                          <small>
                            {entry.count} {isBn ? "লেনদেন" : "transactions"}
                          </small>
                        </div>
                        <div
                          style={{
                            marginLeft: "auto",
                            display: "flex",
                            flexDirection: "column",
                            gap: "2px",
                            textAlign: "right",
                          }}
                        >
                          <strong>
                            {formatMinor(entry.amountMinor, currency, isBn ? "bn-BD" : "en-US")}
                          </strong>
                          <small>{entry.share}%</small>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="chart-card-head">
              <div>
                <h2>{isBn ? "সাম্প্রতিক বিক্রয়" : "Recent sales"}</h2>
                <p>
                  {isBn
                    ? "সর্বশেষ রেকর্ডকৃত রসিদসমূহ"
                    : "Latest recorded receipts"}
                </p>
              </div>
              <Link className="secondary-button" href="/orders">
                <Icon className="button-icon" name="orders" />
                <span>{isBn ? "সব অর্ডার" : "All orders"}</span>
              </Link>
            </div>
            {sales.length === 0 ? (
              <EmptyState
                icon="orders"
                title={isBn ? "এখনো কোনো বিক্রয় নেই" : "No sales recorded yet"}
                action={
                  <Link className="primary-button" href="/sell">
                    <Icon className="button-icon" name="sell" />
                    <span>{isBn ? "প্রথম বিক্রয় করুন" : "Make first sale"}</span>
                  </Link>
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isBn ? "রসিদ" : "Receipt"}</th>
                      <th>{isBn ? "তারিখ" : "Date"}</th>
                      <th>{isBn ? "অবস্থা" : "Status"}</th>
                      <th style={{ textAlign: "right" }}>{isBn ? "মোট" : "Total"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((sale) => (
                      <tr key={sale.id}>
                        <td>
                          <strong>{sale.receiptNumber}</strong>
                        </td>
                        <td>{sale.businessDate}</td>
                        <td>
                          <Badge tone={statusTone(sale.status)}>{sale.status}</Badge>
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>
                          {formatMinor(sale.totalMinor, currency, isBn ? "bn-BD" : "en-US")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
