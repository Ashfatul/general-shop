"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string };

type ActivityRow = {
  id: string;
  receiptNumber: string;
  businessDate: string;
  totalMinor: string;
  status: string;
  paymentMethods: string[];
};

function formatMoney(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function CustomersManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [currency, setCurrency] = useState("BDT");
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/customers`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as {
          currency?: string;
          activity?: ActivityRow[];
          error?: { message?: string };
        };
        if (!response.ok) {
          setError(
            result.error?.message ??
              (isBn ? "তথ্য লোড করা যায়নি।" : "Could not load customer activity."),
          );
          return;
        }
        setCurrency(result.currency ?? "BDT");
        setActivity(result.activity ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "তথ্য লোড করা যায়নি।" : "Could not load customer activity.",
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
        <h1>{isBn ? "গ্রাহক" : "Customers"}</h1>
        <p>{isBn ? "কোনো সক্রিয় স্টোর নেই।" : "No active store yet."}</p>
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
            <h2>{isBn ? "গ্রাহক ও ক্রয় ইতিহাস" : "Customers & Activity"}</h2>
            <p>
              {isBn
                ? "ডাটাবেসে সংরক্ষিত বিক্রয় রসিদ থেকে সাম্প্রতিক গ্রাহক লেনদেন।"
                : "Recent customer transactions from recorded sales."}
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
          <p>{isBn ? "লোড হচ্ছে..." : "Loading..."}</p>
        </div>
      ) : activity.length === 0 ? (
        <div className="panel">
          <p>
            {isBn
              ? "এখনো কোনো গ্রাহক লেনদেন রেকর্ড হয়নি।"
              : "No customer transactions recorded yet."}
          </p>
        </div>
      ) : (
        <div className="panel">
          <ul>
            {activity.map((row) => (
              <li key={row.id}>
                <strong>{row.receiptNumber}</strong> ({row.businessDate}) —{" "}
                {formatMoney(row.totalMinor, currency)} · {row.status} ·{" "}
                {row.paymentMethods.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
