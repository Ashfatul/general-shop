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
  Modal,
  PageHeader,
  SearchableSelect,
  SkeletonTable,
  formatMinor,
  statusTone,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf } from "@/lib/export";

type ShopOption = { id: string; name: string; currency: string };

type SaleTender = {
  id: string;
  method: string;
  status: string;
  amountMinor: string;
  reference?: string | null;
};

type SaleLine = {
  id: string;
  productName: string;
  variantLabel: string;
  sku?: string | null;
  unit?: string;
  quantity: string;
  unitPriceMinor?: string;
  lineTotalMinor: string;
};

type SaleItem = {
  id: string;
  receiptNumber: string;
  status: string;
  currency?: string;
  businessDate: string;
  subtotalMinor?: string;
  discountMinor?: string;
  taxMinor?: string;
  totalMinor: string;
  createdAt: string;
  tenders: SaleTender[];
  lines: SaleLine[];
};

function printReceipt(sale: SaleItem, shopName: string, currency: string) {
  const win = window.open("", "_blank", "width=420,height=640");
  if (!win) return;
  const rows = sale.lines
    .map(
      (line) =>
        `<tr><td>${line.productName}${line.variantLabel && line.variantLabel !== "Default" ? ` (${line.variantLabel})` : ""} × ${line.quantity}</td><td style="text-align:right">${formatMinor(line.lineTotalMinor, currency)}</td></tr>`,
    )
    .join("");
  win.document.write(`<!doctype html><html><head><title>${sale.receiptNumber}</title>
  <style>body{font-family:ui-monospace,monospace;padding:18px;color:#111;max-width:360px;margin:auto}h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse;font-size:12px}td{padding:4px 0;vertical-align:top}.meta{font-size:11px;color:#555;margin-bottom:12px}.row{display:flex;justify-content:space-between;font-size:12px;padding:3px 0}.total{font-weight:700;font-size:15px;border-top:1px dashed #999;margin-top:8px;padding-top:8px}hr{border:0;border-top:1px dashed #bbb;margin:10px 0}</style></head><body>
  <h1>${shopName}</h1>
  <div class="meta">Receipt ${sale.receiptNumber} · ${sale.businessDate}<br/>Status: ${sale.status}</div>
  <table>${rows}</table><hr/>
  <div class="row"><span>Subtotal</span><span>${formatMinor(sale.subtotalMinor ?? sale.totalMinor, currency)}</span></div>
  <div class="row"><span>Tax</span><span>${formatMinor(sale.taxMinor ?? "0", currency)}</span></div>
  <div class="row"><span>Discount</span><span>${formatMinor(sale.discountMinor ?? "0", currency)}</span></div>
  <div class="row total"><span>Total</span><span>${formatMinor(sale.totalMinor, currency)}</span></div>
  <hr/><div class="meta">${sale.tenders.map((tender) => `${tender.method} ${formatMinor(tender.amountMinor, currency)} (${tender.status})`).join("<br/>")}</div>
  <script>window.onload=()=>{window.print()}</script></body></html>`);
  win.document.close();
}

export function OrdersManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const activeShop = shops.find((shop) => shop.id === shopId) ?? shops[0];
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [selected, setSelected] = useState<SaleItem | null>(null);

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/sales?limit=100`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        sales?: SaleItem[];
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "অর্ডার লোড করা যায়নি।" : "Could not load orders."));
        return;
      }
      setSales(result.sales ?? []);
    } catch {
      setError(isBn ? "অর্ডার লোড করা যায়নি।" : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sales.filter((sale) => {
      if (statusFilter && sale.status !== statusFilter) return false;
      if (dateFilter && sale.businessDate !== dateFilter) return false;
      if (!needle) return true;
      return `${sale.receiptNumber} ${sale.tenders.map((tender) => tender.method).join(" ")}`
        .toLowerCase()
        .includes(needle);
    });
  }, [sales, query, statusFilter, dateFilter]);

  const currency = activeShop?.currency ?? "BDT";
  const columns = [
    { header: isBn ? "রসিদ" : "Receipt", value: (row: SaleItem) => row.receiptNumber },
    { header: isBn ? "তারিখ" : "Date", value: (row: SaleItem) => row.businessDate },
    { header: isBn ? "আইটেম" : "Items", value: (row: SaleItem) => row.lines.length },
    {
      header: isBn ? "পেমেন্ট" : "Payment",
      value: (row: SaleItem) =>
        row.tenders.map((tender) => `${tender.method} (${tender.status})`).join(", "),
    },
    { header: isBn ? "অবস্থা" : "Status", value: (row: SaleItem) => row.status },
    { header: "Total", value: (row: SaleItem) => formatMinor(row.totalMinor, currency) },
  ];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "বিক্রয়" : "Sales"}
        title={isBn ? "অর্ডার ও রসিদ" : "Orders & Receipts"}
        subtitle={
          isBn
            ? "সব বিক্রয় রসিদ, পেমেন্ট ও অবস্থা এক জায়গায় দেখুন।"
            : "Browse every receipt, payment status, and line item in one place."
        }
        actions={
          <>
            <Button
              icon="download"
              onClick={() => void exportExcelSmart("orders", columns, filtered, "Orders")}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "orders",
                  title: isBn ? "অর্ডার তালিকা" : "Orders report",
                  columns,
                  rows: filtered,
                })
              }
              variant="secondary"
            >
              PDF
            </Button>
            <Link className="primary-button" href="/sell">
              <Icon className="button-icon" name="sell" />
              <span>{isBn ? "নতুন বিক্রয়" : "New sale"}</span>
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
                aria-label={isBn ? "রসিদ খুঁজুন" : "Search receipts"}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isBn ? "রসিদ নম্বর..." : "Receipt number..."}
                value={query}
              />
            </div>
            <div className="toolbar-group">
              {shops.length > 1 ? (
                <SearchableSelect
                  onChange={selectShop}
                  options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
                  value={shopId}
                />
              ) : null}
              <SearchableSelect
                onChange={setStatusFilter}
                options={[
                  { value: "", label: isBn ? "সব অবস্থা" : "All statuses" },
                  { value: "COMPLETED", label: isBn ? "সম্পন্ন" : "Completed" },
                  { value: "VOIDED", label: isBn ? "বাতিল" : "Voided" },
                ]}
                value={statusFilter}
              />
              <input
                aria-label={isBn ? "তারিখ" : "Business date"}
                className="toolbar-date"
                onChange={(event) => setDateFilter(event.target.value)}
                type="date"
                value={dateFilter}
              />
            </div>
          </div>
          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

          {loading ? (
            <SkeletonTable rows={8} columns={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="orders"
              title={isBn ? "কোনো অর্ডার নেই" : "No orders found"}
              description={
                isBn
                  ? "POS থেকে প্রথম বিক্রয় রেকর্ড করুন।"
                  : "Record your first sale from the POS terminal."
              }
              action={
                <Link className="primary-button" href="/sell">
                  <Icon className="button-icon" name="sell" />
                  <span>{isBn ? "POS খুলুন" : "Open POS"}</span>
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
                    <th>{isBn ? "আইটেম" : "Items"}</th>
                    <th>{isBn ? "পেমেন্ট" : "Payments"}</th>
                    <th>{isBn ? "অবস্থা" : "Status"}</th>
                    <th style={{ textAlign: "right" }}>{isBn ? "মোট" : "Total"}</th>
                    <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((sale) => (
                    <tr key={sale.id}>
                      <td>
                        <strong>{sale.receiptNumber}</strong>
                      </td>
                      <td>{sale.businessDate}</td>
                      <td>{sale.lines.length}</td>
                      <td>
                        <div className="badge-row">
                          {sale.tenders.map((tender) => (
                            <Badge key={tender.id} tone={statusTone(tender.status)}>
                              {tender.method.replaceAll("_", " ")}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td>
                        <Badge tone={statusTone(sale.status)}>{sale.status}</Badge>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>
                        {formatMinor(sale.totalMinor, currency, isBn ? "bn-BD" : "en-US")}
                      </td>
                      <td>
                        <div className="row-actions">
                          <Button
                            icon="eye"
                            onClick={() => setSelected(sale)}
                            variant="ghost"
                          >
                            {isBn ? "দেখুন" : "View"}
                          </Button>
                          <Button
                            icon="print"
                            onClick={() => printReceipt(sale, activeShop?.name ?? "Store", currency)}
                            variant="ghost"
                          >
                            {isBn ? "প্রিন্ট" : "Print"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        onClose={() => setSelected(null)}
        open={Boolean(selected)}
        size="lg"
        subtitle={selected ? `${selected.businessDate} · ${selected.status}` : undefined}
        title={selected ? `${isBn ? "রসিদ" : "Receipt"} ${selected.receiptNumber}` : ""}
      >
        {selected ? (
          <div className="receipt-detail">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isBn ? "পণ্য" : "Item"}</th>
                    <th>{isBn ? "পরিমাণ" : "Qty"}</th>
                    <th style={{ textAlign: "right" }}>{isBn ? "মোট" : "Total"}</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.lines.map((line) => (
                    <tr key={line.id}>
                      <td>
                        <strong>{line.productName}</strong>
                        {line.variantLabel && line.variantLabel !== "Default" ? (
                          <small>{line.variantLabel}</small>
                        ) : null}
                      </td>
                      <td>
                        {line.quantity} {line.unit ?? ""}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {formatMinor(line.lineTotalMinor, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="receipt-summary">
              <div>
                <span>{isBn ? "সাবটোটাল" : "Subtotal"}</span>
                <strong>{formatMinor(selected.subtotalMinor ?? selected.totalMinor, currency)}</strong>
              </div>
              <div>
                <span>{isBn ? "ট্যাক্স" : "Tax"}</span>
                <strong>{formatMinor(selected.taxMinor ?? "0", currency)}</strong>
              </div>
              <div>
                <span>{isBn ? "ছাড়" : "Discount"}</span>
                <strong>{formatMinor(selected.discountMinor ?? "0", currency)}</strong>
              </div>
              <div className="is-total">
                <span>{isBn ? "সর্বমোট" : "Grand total"}</span>
                <strong>{formatMinor(selected.totalMinor, currency)}</strong>
              </div>
            </div>
            <div className="modal-inline-actions">
              <Button
                icon="print"
                onClick={() => printReceipt(selected, activeShop?.name ?? "Store", currency)}
              >
                {isBn ? "রসিদ প্রিন্ট" : "Print receipt"}
              </Button>
              <Button onClick={() => setSelected(null)} variant="secondary">
                {isBn ? "বন্ধ করুন" : "Close"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
