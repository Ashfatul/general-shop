"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SearchableSelect,
  SkeletonTable,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf } from "@/lib/export";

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
  const [shopId, selectShop] = useActiveShopId(shops);
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([]);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/purchases`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        receipts?: PurchaseReceipt[];
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "ক্রয় তথ্য লোড করা যায়নি।" : "Could not load purchases."));
        return;
      }
      setReceipts(result.receipts ?? []);
    } catch {
      setError(isBn ? "ক্রয় তথ্য লোড করা যায়নি।" : "Could not load purchases.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return receipts;
    return receipts.filter((entry) =>
      `${entry.productName} ${entry.variantLabel} ${entry.reason} ${entry.receivedBy}`
        .toLowerCase()
        .includes(needle),
    );
  }, [receipts, query]);

  const columns = [
    { header: isBn ? "পণ্য" : "Product", value: (row: PurchaseReceipt) => row.productName },
    { header: isBn ? "ভ্যারিয়েন্ট" : "Variant", value: (row: PurchaseReceipt) => row.variantLabel },
    { header: isBn ? "পরিমাণ" : "Quantity", value: (row: PurchaseReceipt) => `${row.quantity} ${row.unit}` },
    { header: isBn ? "কারণ" : "Reason", value: (row: PurchaseReceipt) => row.reason },
    { header: isBn ? "গ্রহণকারী" : "Received by", value: (row: PurchaseReceipt) => row.receivedBy },
    { header: isBn ? "তারিখ" : "Date", value: (row: PurchaseReceipt) => row.createdAt.slice(0, 10) },
  ];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "স্টক" : "Inventory"}
        title={isBn ? "ক্রয় ও স্টক গ্রহণ" : "Purchases & Receiving"}
        subtitle={
          isBn
            ? "ইনভেন্টরিতে গৃহীত স্টক চালান ও সরবরাহের ইতিহাস দেখুন।"
            : "Review stock receiving movements and supplier deliveries."
        }
        actions={
          <>
            <Button
              icon="download"
              onClick={() => void exportExcelSmart("purchases", columns, filtered, "Purchases")}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "purchases",
                  title: isBn ? "ক্রয় তালিকা" : "Purchase receipts",
                  columns,
                  rows: filtered,
                })
              }
              variant="secondary"
            >
              PDF
            </Button>
            <Link className="primary-button" href="/inventory">
              <Icon className="button-icon" name="plus" />
              <span>{isBn ? "স্টক গ্রহণ" : "Receive stock"}</span>
            </Link>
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
        <div className="panel">
          <div className="table-toolbar">
            <div className="toolbar-search">
              <Icon name="search" />
              <input
                aria-label={isBn ? "ক্রয় খুঁজুন" : "Search purchases"}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isBn ? "পণ্য বা সরবরাহকারী..." : "Product or supplier..."}
                value={query}
              />
            </div>
            {shops.length > 1 ? (
              <SearchableSelect
                onChange={selectShop}
                options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
                value={shopId}
              />
            ) : null}
          </div>
          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

          {loading ? (
            <SkeletonTable rows={6} columns={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="purchases"
              title={isBn ? "কোনো স্টক গ্রহণ নেই" : "No stock receiving records yet"}
              description={
                isBn
                  ? "স্টক গ্রহণ করুন যাতে ইনভেন্টরি ট্র্যাক করা যায়।"
                  : "Receive stock to start tracking purchases and inventory."
              }
              action={
                <Link className="primary-button" href="/inventory">
                  <Icon className="button-icon" name="inventory" />
                  <span>{isBn ? "স্টক গ্রহণ করুন" : "Receive stock"}</span>
                </Link>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isBn ? "পণ্য" : "Product"}</th>
                    <th>{isBn ? "পরিমাণ" : "Quantity"}</th>
                    <th>{isBn ? "কারণ / রেফারেন্স" : "Reason / reference"}</th>
                    <th>{isBn ? "গ্রহণকারী" : "Received by"}</th>
                    <th>{isBn ? "তারিখ" : "Date"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <strong>{entry.productName}</strong>
                        <small>{entry.variantLabel}</small>
                      </td>
                      <td>
                        <strong>+{entry.quantity}</strong> {entry.unit}
                      </td>
                      <td>
                        {entry.reason || "—"}
                        {entry.referenceId ? <small>#{entry.referenceId.slice(0, 8)}</small> : null}
                      </td>
                      <td>{entry.receivedBy || "—"}</td>
                      <td>{new Date(entry.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
