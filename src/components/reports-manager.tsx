"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SearchableSelect,
  SkeletonCards,
  SkeletonTable,
  formatMinor,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcel, exportPdf, type ExportColumn } from "@/lib/export";

type ShopOption = { id: string; name: string; currency: string };

type MonthlyRow = {
  month: string;
  salesCount: number;
  salesTotalMinor: string;
  salesTaxMinor: string;
  purchaseCount: number;
  purchaseTotalMinor: string;
};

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
    purchaseQuantity?: number;
    purchaseTotalMinor?: string;
    adjustmentCount?: number;
  };
  monthly?: MonthlyRow[];
  typeBreakdown?: { type: string; count: number; amountMinor: string }[];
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

export function ReportsManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [months, setMonths] = useState("6");
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/reports?months=${months}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ReportsData & {
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "রিপোর্ট লোড করা যায়নি।" : "Could not load reports."));
        return;
      }
      setData(result);
    } catch {
      setError(isBn ? "রিপোর্ট লোড করা যায়নি।" : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }, [shopId, months, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const currency = data?.currency ?? shops.find((shop) => shop.id === shopId)?.currency ?? "BDT";
  const money = (value: string | undefined) =>
    formatMinor(value ?? "0", currency, isBn ? "bn-BD" : "en-US");

  const monthly = useMemo(() => {
    const list = data?.monthly ?? [];
    const max = Math.max(1, ...list.map((row) => Number(row.salesTotalMinor)));
    return list.map((row) => ({
      ...row,
      height: Math.max(4, Math.round((Number(row.salesTotalMinor) / max) * 100)),
    }));
  }, [data?.monthly]);

  const stats: { label: string; value: string; meta: string; icon: IconName; tone: string }[] =
    data
      ? [
          {
            label: isBn ? "মোট বিক্রয়" : "Gross sales",
            value: money(data.summary.totalMinor),
            meta: `${data.summary.salesCount} ${isBn ? "রসিদ" : "receipts"}`,
            icon: "sell",
            tone: "primary",
          },
          {
            label: isBn ? "মোট ক্রয়" : "Purchases",
            value: money(data.summary.purchaseTotalMinor),
            meta: `${data.summary.purchaseCount ?? 0} ${isBn ? "চালান" : "receipts"} · ${data.summary.purchaseQuantity ?? 0} ${isBn ? "ইউনিট" : "units"}`,
            icon: "purchases",
            tone: "info",
          },
          {
            label: isBn ? "ট্যাক্স" : "Tax collected",
            value: money(data.summary.taxMinor),
            meta: `${isBn ? "নিট" : "Net"} ${money(data.summary.subtotalMinor)}`,
            icon: "wallet",
            tone: "success",
          },
          {
            label: isBn ? "গ্রাহক" : "Customers",
            value: String(data.summary.customerCount ?? 0),
            meta: `${isBn ? "সক্রিয় পণ্য" : "Active products"} ${data.summary.activeProductCount} · ${isBn ? "কম স্টক" : "Low stock"} ${data.summary.lowStockCount}`,
            icon: "customers",
            tone: "warning",
          },
        ]
      : [];

  const monthlyColumns: ExportColumn<MonthlyRow>[] = [
    { header: "Month", value: (row) => row.month },
    { header: "Sales count", value: (row) => row.salesCount },
    { header: "Sales total", value: (row) => money(row.salesTotalMinor) },
    { header: "Sales tax", value: (row) => money(row.salesTaxMinor) },
    { header: "Purchase count", value: (row) => row.purchaseCount },
    { header: "Purchase total", value: (row) => money(row.purchaseTotalMinor) },
  ];

  function exportReportExcel() {
    if (!data) return;
    const summaryColumns: ExportColumn<{ metric: string; value: string }>[] = [
      { header: "Metric", value: (row) => row.metric },
      { header: "Value", value: (row) => row.value },
    ];
    void exportExcel("reports", [
      {
        name: "Summary",
        columns: summaryColumns,
        rows: [
          { metric: "Gross sales", value: money(data.summary.totalMinor) },
          { metric: "Tax", value: money(data.summary.taxMinor) },
          { metric: "Subtotal", value: money(data.summary.subtotalMinor) },
          { metric: "Purchase total", value: money(data.summary.purchaseTotalMinor) },
          { metric: "Sales count", value: String(data.summary.salesCount) },
          { metric: "Customer count", value: String(data.summary.customerCount ?? 0) },
        ],
      },
      { name: "Monthly", columns: monthlyColumns, rows: monthly },
    ]);
  }

  function exportReportPdf() {
    if (!data) return;
    void exportPdf({
      filename: "reports",
      title: isBn ? "স্টোর রিপোর্ট" : "Store report",
      subtitle: `${months} ${isBn ? "মাস" : "months"} · ${isBn ? "মোট বিক্রয়" : "Gross sales"} ${money(data.summary.totalMinor)}`,
      columns: monthlyColumns,
      rows: monthly,
    });
  }

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "বিশ্লেষণ" : "Insights"}
        title={isBn ? "রিপোর্ট ও বিশ্লেষণ" : "Reports & Analytics"}
        subtitle={
          isBn
            ? "মাসিক বিক্রয়, ক্রয় ও লাভের ধারা রিয়েল-টাইমে দেখুন।"
            : "Track monthly sales, purchases, payment mix, and top products."
        }
        actions={
          <>
            <Button icon="download" onClick={exportReportExcel} variant="secondary">
              Excel
            </Button>
            <Button icon="file" onClick={exportReportPdf} variant="secondary">
              PDF
            </Button>
          </>
        }
      />

      {shops.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="store"
            title={isBn ? "কোনো সক্রিয় স্টোর নেই" : "No active store yet"}
            action={
              <Link className="primary-button" href="/onboarding">
                {isBn ? "স্টোর তৈরি করুন" : "Create store"}
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="panel">
            <div className="table-toolbar">
              <div className="toolbar-group">
                {shops.length > 1 ? (
                  <SearchableSelect
                    onChange={selectShop}
                    options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
                    value={shopId}
                  />
                ) : null}
                <SearchableSelect
                  onChange={setMonths}
                  options={[
                    { value: "3", label: isBn ? "৩ মাস" : "Last 3 months" },
                    { value: "6", label: isBn ? "৬ মাস" : "Last 6 months" },
                    { value: "12", label: isBn ? "১২ মাস" : "Last 12 months" },
                  ]}
                  value={months}
                />
              </div>
              <Button busy={loading} icon="refresh" onClick={() => void load()} variant="ghost">
                {isBn ? "রিফ্রেশ" : "Refresh"}
              </Button>
            </div>
            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
          </div>

          {loading && !data ? (
            <>
              <SkeletonCards count={4} />
              <div className="panel">
                <SkeletonTable rows={6} columns={6} />
              </div>
            </>
          ) : data ? (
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
                    <span className="stat-meta">{stat.meta}</span>
                  </div>
                ))}
              </div>

              <div className="chart-grid">
                <div className="panel chart-card">
                  <div className="chart-card-head">
                    <div>
                      <h2>{isBn ? "মাসিক বিক্রয় ও ক্রয়" : "Monthly sales & purchases"}</h2>
                      <p>
                        {isBn
                          ? "মাসভিত্তিক মোট বিক্রয় ও স্টক ক্রয়ের তুলনা"
                          : "Compare monthly sales against purchase costs"}
                      </p>
                    </div>
                  </div>
                  {monthly.length === 0 ? (
                    <EmptyState
                      icon="chart"
                      title={isBn ? "তথ্য নেই" : "No monthly data yet"}
                    />
                  ) : (
                    <>
                      <div className="bar-chart">
                        {monthly.map((row) => (
                          <div className="bar-chart-col" key={row.month}>
                            <span className="bar-chart-value">
                              {formatMinor(row.salesTotalMinor, currency)}
                            </span>
                            <div className="bar-chart-track">
                              <div
                                className="bar-chart-fill"
                                style={{ height: `${row.height}%` }}
                                title={`${row.month}: ${money(row.salesTotalMinor)}`}
                              />
                            </div>
                            <span className="bar-chart-label">
                              {new Date(`${row.month}-01T00:00:00Z`).toLocaleDateString(
                                isBn ? "bn-BD" : "en-US",
                                { month: "short", timeZone: "UTC" },
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="table-wrap" style={{ marginTop: 16 }}>
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>{isBn ? "মাস" : "Month"}</th>
                              <th>{isBn ? "বিক্রয়" : "Sales"}</th>
                              <th>{isBn ? "ট্যাক্স" : "Tax"}</th>
                              <th>{isBn ? "ক্রয়" : "Purchases"}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {monthly.map((row) => (
                              <tr key={row.month}>
                                <td>
                                  <strong>{row.month}</strong>
                                </td>
                                <td>
                                  {money(row.salesTotalMinor)}{" "}
                                  <small>
                                    ({row.salesCount} {isBn ? "রসিদ" : "receipts"})
                                  </small>
                                </td>
                                <td>{money(row.salesTaxMinor)}</td>
                                <td>
                                  {money(row.purchaseTotalMinor)}{" "}
                                  <small>
                                    ({row.purchaseCount} {isBn ? "চালান" : "receipts"})
                                  </small>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                <div className="panel">
                  <div className="chart-card-head">
                    <div>
                      <h2>{isBn ? "লেনদেনের ধরন" : "Transaction types"}</h2>
                      <p>
                        {isBn
                          ? "বিক্রয়, ক্রয় ও স্টক সমন্বয়ের সারসংক্ষেপ"
                          : "Sales, purchases, and stock adjustments"}
                      </p>
                    </div>
                  </div>
                  <div className="type-breakdown">
                    {(data.typeBreakdown ?? []).map((entry) => (
                      <div className="type-breakdown-row" key={entry.type}>
                        <span className="stat-icon is-primary">
                          <Icon
                            name={
                              entry.type === "SALE"
                                ? "sell"
                                : entry.type === "PURCHASE"
                                  ? "purchases"
                                  : "inventory"
                            }
                          />
                        </span>
                        <div>
                          <strong>{entry.type}</strong>
                          <small>
                            {entry.count} {isBn ? "রেকর্ড" : "records"}
                          </small>
                        </div>
                        <strong style={{ marginLeft: "auto" }}>
                          {entry.type === "ADJUSTMENT"
                            ? "—"
                            : money(entry.amountMinor)}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="chart-grid">
                <div className="panel">
                  <div className="chart-card-head">
                    <div>
                      <h2>{isBn ? "পেমেন্ট মাধ্যম" : "Payment mix"}</h2>
                      <p>
                        {isBn ? "মাধ্যম ও অবস্থা অনুযায়ী" : "By method and status"}
                      </p>
                    </div>
                  </div>
                  {data.paymentMix.length === 0 ? (
                    <EmptyState
                      icon="wallet"
                      title={isBn ? "কোনো পেমেন্ট নেই" : "No payment data yet"}
                    />
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{isBn ? "মাধ্যম" : "Method"}</th>
                            <th>{isBn ? "অবস্থা" : "Status"}</th>
                            <th>{isBn ? "সংখ্যা" : "Count"}</th>
                            <th style={{ textAlign: "right" }}>{isBn ? "পরিমাণ" : "Amount"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.paymentMix.map((entry) => (
                            <tr key={`${entry.method}-${entry.status}`}>
                              <td>
                                <strong>{entry.method.replaceAll("_", " ")}</strong>
                              </td>
                              <td>
                                <Badge tone={entry.status === "CONFIRMED" ? "success" : "warning"}>
                                  {entry.status}
                                </Badge>
                              </td>
                              <td>{entry.count}</td>
                              <td style={{ textAlign: "right" }}>{money(entry.amountMinor)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="panel">
                  <div className="chart-card-head">
                    <div>
                      <h2>{isBn ? "শীর্ষ বিক্রিত পণ্য" : "Top selling products"}</h2>
                      <p>
                        {isBn ? "আয় অনুসারে শীর্ষ ১০" : "Top 10 by revenue"}
                      </p>
                    </div>
                  </div>
                  {data.topProducts.length === 0 ? (
                    <EmptyState
                      icon="products"
                      title={isBn ? "কোনো বিক্রয় নেই" : "No sales recorded yet"}
                    />
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{isBn ? "পণ্য" : "Product"}</th>
                            <th>{isBn ? "বিক্রীত" : "Sold"}</th>
                            <th style={{ textAlign: "right" }}>{isBn ? "আয়" : "Revenue"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.topProducts.map((item) => (
                            <tr key={`${item.productName}-${item.variantLabel}`}>
                              <td>
                                <strong>{item.productName}</strong>
                                {item.variantLabel && item.variantLabel !== "Default" ? (
                                  <small>{item.variantLabel}</small>
                                ) : null}
                              </td>
                              <td>{item.quantity}</td>
                              <td style={{ textAlign: "right" }}>
                                {money(item.lineTotalMinor)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
