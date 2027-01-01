"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string; currency: string };

type ReportsData = {
  currency: string;
  summary: {
    salesCount: number;
    subtotalMinor: string;
    taxMinor: string;
    totalMinor: string;
    activeProductCount: number;
    lowStockCount: number;
  };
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

function formatMoney(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ReportsManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) {
      return;
    }

    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/reports`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as ReportsData & {
          error?: { message?: string };
        };
        if (!response.ok) {
          setError(
            result.error?.message ??
              (isBn ? "রিপোর্ট লোড করা যায়নি।" : "Could not load reports."),
          );
          return;
        }
        setData(result);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "রিপোর্ট লোড করা যায়নি।" : "Could not load reports.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [shopId, isBn]);

  if (shops.length === 0) {
    return (
      <section className="module-page">
        <h1>{isBn ? "রিপোর্ট" : "Reports"}</h1>
        <p>
          {isBn
            ? "কোনো সক্রিয় স্টোর নেই।"
            : "No active store yet."}
        </p>
        <Link className="primary-link" href="/onboarding">
          {isBn ? "স্টোর তৈরি করুন" : "Create store"}
        </Link>
      </section>
    );
  }

  return (
    <section className="page-stack">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{isBn ? "স্টোর রিপোর্ট" : "Store Reports"}</h2>
            <p>
              {isBn
                ? "ডাটাবেস থেকে রিয়েল-টাইম বিক্রয় ও ইনভেন্টরি সারসংক্ষেপ।"
                : "Live sales and inventory aggregates from PostgreSQL."}
            </p>
          </div>
          {shops.length > 1 ? (
            <select
              value={shopId}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setShopId(event.target.value);
              }}
              aria-label={isBn ? "স্টোর নির্বাচন করুন" : "Select store"}
            >
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="form-error" style={{ marginTop: "1rem" }}>
            {error}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="panel">
          <p>{isBn ? "রিপোর্ট লোড হচ্ছে..." : "Loading reports..."}</p>
        </div>
      ) : data ? (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
            }}
          >
            <div className="panel">
              <p>{isBn ? "মোট বিক্রয়" : "Total Sales"}</p>
              <h3>{data.summary.salesCount}</h3>
            </div>
            <div className="panel">
              <p>{isBn ? "মোট আয়" : "Gross Revenue"}</p>
              <h3>{formatMoney(data.summary.totalMinor, data.currency)}</h3>
            </div>
            <div className="panel">
              <p>{isBn ? "সক্রিয় পণ্য" : "Active Products"}</p>
              <h3>{data.summary.activeProductCount}</h3>
            </div>
            <div className="panel">
              <p>{isBn ? "কম স্টক সতর্কতা" : "Low Stock Warnings"}</p>
              <h3>{data.summary.lowStockCount}</h3>
            </div>
          </div>

          <div className="panel">
            <h3>{isBn ? "শীর্ষ বিক্রিত পণ্য" : "Top Products"}</h3>
            {data.topProducts.length === 0 ? (
              <p>{isBn ? "এখনো কোনো বিক্রয় নেই।" : "No sales recorded yet."}</p>
            ) : (
              <ul>
                {data.topProducts.map((item) => (
                  <li key={`${item.productName}-${item.variantLabel}`}>
                    <strong>{item.productName}</strong> ({item.variantLabel}) —{" "}
                    {item.quantity} sold ·{" "}
                    {formatMoney(item.lineTotalMinor, data.currency)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel">
            <h3>{isBn ? "পেমেন্ট মাধ্যম" : "Payment Mix"}</h3>
            {data.paymentMix.length === 0 ? (
              <p>{isBn ? "কোনো পেমেন্ট তথ্য নেই।" : "No payment data yet."}</p>
            ) : (
              <ul>
                {data.paymentMix.map((entry) => (
                  <li key={`${entry.method}-${entry.status}`}>
                    <strong>{entry.method}</strong> ({entry.status}) —{" "}
                    {entry.count} tx ·{" "}
                    {formatMoney(entry.amountMinor, data.currency)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
