"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string; currency: string };

type SaleTender = {
  id: string;
  method: string;
  status: string;
  amountMinor: string;
};

type SaleLine = {
  id: string;
  productName: string;
  variantLabel: string;
  quantity: string;
  lineTotalMinor: string;
};

type SaleItem = {
  id: string;
  receiptNumber: string;
  status: string;
  businessDate: string;
  totalMinor: string;
  createdAt: string;
  tenders: SaleTender[];
  lines: SaleLine[];
};

function formatMoney(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function OrdersManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [error, setError] = useState("");

  const activeShop = shops.find((shop) => shop.id === shopId) ?? shops[0];

  useEffect(() => {
    if (!shopId) {
      return;
    }

    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(
          `/api/v1/shops/${shopId}/sales?limit=50`,
          { cache: "no-store", signal: controller.signal },
        );
        const result = (await response.json()) as {
          sales?: SaleItem[];
          error?: { message?: string };
        };
        if (!response.ok) {
          setError(
            result.error?.message ??
              (isBn ? "বিক্রয়/অর্ডার লোড করা যায়নি।" : "Could not load sales."),
          );
          return;
        }
        setSales(result.sales ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "বিক্রয়/অর্ডার লোড করা যায়নি।" : "Could not load sales.",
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
        <h1>{isBn ? "অর্ডার ও বিক্রয়" : "Orders & Sales"}</h1>
        <p>
          {isBn
            ? "কোনো সক্রিয় স্টোর নেই। প্রথমে একটি স্টোর তৈরি করুন।"
            : "No active store yet. Create a store first."}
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
            <h2>{isBn ? "অর্ডার ও বিক্রয় তালিকা" : "Orders & Sales"}</h2>
            <p>
              {isBn
                ? "ডাটাবেস থেকে সংরক্ষিত রসিদ ও পেমেন্ট অবস্থা।"
                : "Live receipts and payment statuses from the database."}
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
          <p>{isBn ? "লোড হচ্ছে..." : "Loading sales..."}</p>
        </div>
      ) : sales.length === 0 ? (
        <div className="panel">
          <p>
            {isBn
              ? "এই স্টোরে এখনো কোনো বিক্রয় রেকর্ড নেই।"
              : "No sales recorded for this store yet."}
          </p>
          <Link className="secondary-button" href="/sell">
            {isBn ? "বিক্রয় শুরু করুন" : "Go to Sell"}
          </Link>
        </div>
      ) : (
        <div className="panel">
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--line)" }}>
                  <th style={{ padding: "8px" }}>{isBn ? "রসিদ" : "Receipt"}</th>
                  <th style={{ padding: "8px" }}>{isBn ? "তারিখ" : "Date"}</th>
                  <th style={{ padding: "8px" }}>{isBn ? "আইটেম" : "Items"}</th>
                  <th style={{ padding: "8px" }}>{isBn ? "পেমেন্ট" : "Payments"}</th>
                  <th style={{ padding: "8px" }}>{isBn ? "অবস্থা" : "Status"}</th>
                  <th style={{ padding: "8px", textAlign: "right" }}>
                    {isBn ? "মোট" : "Total"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr
                    key={sale.id}
                    style={{ borderBottom: "1px solid var(--line)" }}
                  >
                    <td style={{ padding: "8px", fontWeight: 600 }}>
                      {sale.receiptNumber}
                    </td>
                    <td style={{ padding: "8px" }}>{sale.businessDate}</td>
                    <td style={{ padding: "8px" }}>{sale.lines.length}</td>
                    <td style={{ padding: "8px" }}>
                      {sale.tenders
                        .map((tender) => `${tender.method} (${tender.status})`)
                        .join(", ")}
                    </td>
                    <td style={{ padding: "8px" }}>{sale.status}</td>
                    <td style={{ padding: "8px", textAlign: "right", fontWeight: 600 }}>
                      {formatMoney(sale.totalMinor, activeShop?.currency ?? "BDT")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
