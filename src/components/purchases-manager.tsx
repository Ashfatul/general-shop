"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string };

type PurchaseReceipt = {
  id: string;
  productName: string;
  variantLabel: string;
  unit: string;
  quantity: string;
  reason: string;
  referenceId: string;
  receivedBy: string;
  createdAt: string;
};

export function PurchasesManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([]);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/purchases`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as {
          receipts?: PurchaseReceipt[];
          error?: { message?: string };
        };
        if (!response.ok) {
          setError(
            result.error?.message ??
              (isBn ? "ক্রয় তথ্য লোড করা যায়নি।" : "Could not load purchases."),
          );
          return;
        }
        setReceipts(result.receipts ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "ক্রয় তথ্য লোড করা যায়নি।" : "Could not load purchases.",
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
        <h1>{isBn ? "ক্রয় ও স্টক গ্রহণ" : "Purchases & Receiving"}</h1>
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
            <h2>{isBn ? "ক্রয় ও স্টক গ্রহণ ইতিহাস" : "Purchases & Receiving"}</h2>
            <p>
              {isBn
                ? "ইনভেন্টরিতে গৃহীত স্টক চালানের তালিকা।"
                : "Recorded stock receiving movements from PostgreSQL."}
            </p>
          </div>
          <Link className="secondary-button" href="/inventory">
            {isBn ? "স্টক গ্রহণ করুন" : "Receive stock"}
          </Link>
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
            style={{ marginTop: "1rem" }}
          >
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
        ) : null}
        {error ? (
          <p role="alert" className="form-error" style={{ marginTop: "1rem" }}>
            {error}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="panel">
          <p>{isBn ? "লোড হচ্ছে..." : "Loading purchases..."}</p>
        </div>
      ) : receipts.length === 0 ? (
        <div className="panel">
          <p>
            {isBn
              ? "এখনো কোনো স্টক গ্রহণ রেকর্ড নেই।"
              : "No stock receiving records yet."}
          </p>
        </div>
      ) : (
        <div className="panel">
          <ul>
            {receipts.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.productName}</strong> ({entry.variantLabel}) — +
                {entry.quantity} {entry.unit} · {entry.createdAt.slice(0, 10)}
                {entry.receivedBy ? ` · ${entry.receivedBy}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
