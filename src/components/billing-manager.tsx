"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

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
  invoices: {
    id: string;
    invoiceNumber: string;
    status: string;
    currency: string;
    totalMinor: string;
    issuedAt: string;
    dueAt: string | null;
    paidAt: string | null;
  }[];
  plans: Plan[];
};

function formatMoney(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function BillingManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/billing`, {
          cache: "no-store",
          signal: controller.signal,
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
        if (!controller.signal.aborted) {
          setError(
            isBn ? "বিলিং তথ্য লোড করা যায়নি।" : "Could not load billing.",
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
        <h1>{isBn ? "বিলিং ও সাবস্ক্রিপশন" : "Billing & Subscriptions"}</h1>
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
            <h2>{isBn ? "বিলিং ও সাবস্ক্রিপশন" : "Billing & Subscriptions"}</h2>
            <p>
              {isBn
                ? "ডাটাবেস থেকে বর্তমান প্ল্যান এবং ইনভয়েস ইতিহাস।"
                : "Current plan and invoice history from PostgreSQL."}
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
          <p>{isBn ? "লোড হচ্ছে..." : "Loading billing..."}</p>
        </div>
      ) : data ? (
        <>
          <div className="panel">
            <h3>{isBn ? "বর্তমান সাবস্ক্রিপশন" : "Current Subscription"}</h3>
            {data.subscription ? (
              <div>
                <p>
                  <strong>{data.subscription.plan.name}</strong> (
                  {data.subscription.status}) —{" "}
                  {formatMoney(
                    data.subscription.plan.priceMinor,
                    data.subscription.plan.currency,
                  )}{" "}
                  / {data.subscription.plan.interval}
                </p>
                <p>
                  {isBn ? "মেয়াদ:" : "Period:"}{" "}
                  {data.subscription.currentPeriodStart.slice(0, 10)} →{" "}
                  {data.subscription.currentPeriodEnd.slice(0, 10)}
                </p>
              </div>
            ) : (
              <p>
                {isBn
                  ? "এই স্টোরের জন্য কোনো সক্রিয় সাবস্ক্রিপশন নেই।"
                  : "No active subscription assigned to this store yet."}
              </p>
            )}
          </div>

          <div className="panel">
            <h3>{isBn ? "ইনভয়েস ইতিহাস" : "Invoice History"}</h3>
            {data.invoices.length === 0 ? (
              <p>{isBn ? "কোনো ইনভয়েস নেই।" : "No invoices issued yet."}</p>
            ) : (
              <ul>
                {data.invoices.map((invoice) => (
                  <li key={invoice.id}>
                    <strong>{invoice.invoiceNumber}</strong> — {invoice.status} ·{" "}
                    {formatMoney(invoice.totalMinor, invoice.currency)} ·{" "}
                    {invoice.issuedAt.slice(0, 10)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {data.plans.length > 0 ? (
            <div className="panel">
              <h3>{isBn ? "উপলব্ধ প্ল্যান" : "Available Plans"}</h3>
              <ul>
                {data.plans.map((plan) => (
                  <li key={plan.id}>
                    <strong>{plan.name}</strong> —{" "}
                    {formatMoney(plan.priceMinor, plan.currency)} /{" "}
                    {plan.interval}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
