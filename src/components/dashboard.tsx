"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type StoreOption = { id: string; name: string; currency: string };

type ReportsData = {
  currency: string;
  summary: {
    salesCount: number;
    totalMinor: string;
    activeProductCount: number;
    lowStockCount: number;
  };
};

type SaleItem = {
  id: string;
  receiptNumber: string;
  businessDate: string;
  totalMinor: string;
  status: string;
};

function formatMoney(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function Dashboard() {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [store, setStore] = useState<StoreOption | null>(null);
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const meResponse = await fetch("/api/v1/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!meResponse.ok) {
          setError(isBn ? "সাইন ইন করুন।" : "Sign in to view your dashboard.");
          return;
        }
        const me = (await meResponse.json()) as {
          user?: { stores?: StoreOption[] };
        };
        const firstStore = me.user?.stores?.[0] ?? null;
        if (!firstStore) {
          return;
        }
        setStore(firstStore);

        const [reportsRes, salesRes] = await Promise.all([
          fetch(`/api/v1/shops/${firstStore.id}/reports`, {
            cache: "no-store",
            signal: controller.signal,
          }),
          fetch(`/api/v1/shops/${firstStore.id}/sales?limit=5`, {
            cache: "no-store",
            signal: controller.signal,
          }),
        ]);

        if (reportsRes.ok) {
          setReports((await reportsRes.json()) as ReportsData);
        }
        if (salesRes.ok) {
          const payload = (await salesRes.json()) as { sales?: SaleItem[] };
          setSales(payload.sales ?? []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "ড্যাশবোর্ড লোড করা যায়নি।" : "Could not load dashboard.",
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
  }, [isBn]);

  if (loading) {
    return (
      <section className="page-stack">
        <p>{isBn ? "ড্যাশবোর্ড লোড হচ্ছে..." : "Loading dashboard..."}</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-stack">
        <p role="alert" className="form-error">
          {error}
        </p>
      </section>
    );
  }

  if (!store) {
    return (
      <section className="page-stack">
        <h1>{isBn ? "ড্যাশবোর্ড" : "Dashboard"}</h1>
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

  const currency = reports?.currency ?? store.currency;

  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <h1>{store.name}</h1>
          <p className="page-intro">
            {isBn
              ? "ডাটাবেস থেকে রিয়েল-টাইম সারসংক্ষেপ।"
              : "Live store metrics from PostgreSQL."}
          </p>
        </div>
        <Link className="primary-link" href="/sell">
          {isBn ? "বিক্রয় শুরু করুন" : "Open Sell"}
        </Link>
      </div>

      {reports ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "12px",
          }}
        >
          <div className="panel">
            <p>{isBn ? "মোট বিক্রয়" : "Total Sales"}</p>
            <h3>{reports.summary.salesCount}</h3>
          </div>
          <div className="panel">
            <p>{isBn ? "মোট আয়" : "Gross Revenue"}</p>
            <h3>{formatMoney(reports.summary.totalMinor, currency)}</h3>
          </div>
          <div className="panel">
            <p>{isBn ? "সক্রিয় পণ্য" : "Active Products"}</p>
            <h3>{reports.summary.activeProductCount}</h3>
          </div>
          <div className="panel">
            <p>{isBn ? "কম স্টক সতর্কতা" : "Low Stock Warnings"}</p>
            <h3>{reports.summary.lowStockCount}</h3>
          </div>
        </div>
      ) : null}

      <div className="panel">
        <h3>{isBn ? "সাম্প্রতিক বিক্রয়" : "Recent Sales"}</h3>
        {sales.length === 0 ? (
          <p>{isBn ? "এখনো কোনো বিক্রয় নেই।" : "No sales recorded yet."}</p>
        ) : (
          <ul>
            {sales.map((sale) => (
              <li key={sale.id}>
                <strong>{sale.receiptNumber}</strong> ({sale.businessDate}) —{" "}
                {formatMoney(sale.totalMinor, currency)} · {sale.status}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
