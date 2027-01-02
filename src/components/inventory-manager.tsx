"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf, importSpreadsheetFile, pickColumn } from "@/lib/export";

type ShopOption = { id: string; name: string };
type LocationOption = { id: string; name: string; isDefault: boolean };
type VariantOption = {
  id: string;
  label: string;
  sku: string | null;
  unit: string;
  product: { name: string; imageRef: string | null };
};
type StockBalance = {
  locationId: string;
  variantId: string;
  onHand: string;
  reserved: string;
  updatedAt: string;
  location: { name: string };
  variant: {
    label: string;
    unit: string;
    sku: string | null;
    product: { name: string; imageRef: string | null };
  };
};
type StockMovement = {
  id: string;
  type: "RECEIPT" | "ADJUSTMENT" | "SALE";
  quantity: string;
  reason: string;
  createdAt: string;
  location: { name: string };
  variant: {
    label: string;
    unit: string;
    product: { name: string; imageRef: string | null };
  };
};
type InventoryData = {
  locations: LocationOption[];
  variants: VariantOption[];
  balances: StockBalance[];
  movements: StockMovement[];
  canReceive: boolean;
  canAdjust: boolean;
  error?: { message?: string };
};

function formatQuantity(value: string, locale: string) {
  const quantity = Number(value);
  return Number.isFinite(quantity)
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(quantity)
    : value;
}

export function InventoryManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [data, setData] = useState<InventoryData | null>(null);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"stock" | "tracking">("stock");
  const [query, setQuery] = useState("");
  const [filterLocationId, setFilterLocationId] = useState("");
  const [movementFilter, setMovementFilter] = useState("");
  const [modal, setModal] = useState<"receive" | "edit" | null>(null);
  const [selectedBalance, setSelectedBalance] = useState<StockBalance | null>(null);
  const [locationId, setLocationId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [type, setType] = useState<"RECEIPT" | "ADJUSTMENT">("RECEIPT");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingKey, setDeletingKey] = useState("");
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const queryString = filterLocationId
        ? `?locationId=${encodeURIComponent(filterLocationId)}`
        : "";
      const response = await fetch(`/api/v1/shops/${shopId}/inventory${queryString}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as InventoryData;
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "স্টক লোড করা যায়নি।" : "Could not load inventory."));
        return;
      }
      setData(result);
      setLocationId((current) => current || result.locations[0]?.id || "");
      setVariantId((current) => current || result.variants[0]?.id || "");
      if (!result.canReceive && result.canAdjust) setType("ADJUSTMENT");
    } catch {
      setError(isBn ? "স্টক লোড করা যায়নি।" : "Could not load inventory.");
    } finally {
      setLoading(false);
    }
  }, [shopId, filterLocationId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredBalances = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!data) return [];
    return data.balances.filter((balance) => {
      if (!needle) return true;
      return `${balance.variant.product.name} ${balance.variant.label} ${balance.variant.sku ?? ""} ${balance.location.name}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query]);

  const filteredMovements = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.movements.filter((movement) => {
      if (movementFilter && movement.type !== movementFilter) return false;
      if (!needle) return true;
      return `${movement.variant.product.name} ${movement.variant.label} ${movement.reason} ${movement.location.name}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, movementFilter, query]);

  function openReceive() {
    setFormError("");
    setQuantity("");
    setReason("");
    setLocationId(data?.locations[0]?.id ?? "");
    setVariantId(data?.variants[0]?.id ?? "");
    setType(data?.canReceive ? "RECEIPT" : "ADJUSTMENT");
    setModal("receive");
  }

  function openEdit(balance: StockBalance) {
    setSelectedBalance(balance);
    setQuantity(balance.onHand);
    setReason(isBn ? "স্টক সমন্বয়" : "Stock adjustment");
    setFormError("");
    setModal("edit");
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !locationId || !variantId) return;
    setSaving(true);
    setFormError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/inventory/movements`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          type,
          locationId,
          variantId,
          quantity: quantity.trim(),
          reason: reason.trim(),
        }),
      });
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "স্টক সংরক্ষণ করা যায়নি।" : "Could not save stock movement."),
        );
        return;
      }
      setModal(null);
      setNotice(isBn ? "স্টক আপডেট হয়েছে।" : "Stock updated.");
      await load();
    } catch {
      setFormError(isBn ? "স্টক সংরক্ষণ করা যায়নি।" : "Could not save stock movement.");
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBalance) return;
    setSaving(true);
    setFormError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/inventory/balances`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationId: selectedBalance.locationId,
          variantId: selectedBalance.variantId,
          onHand: quantity.trim(),
          reason: reason.trim() || "Stock adjustment",
        }),
      });
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "স্টক সংরক্ষণ করা যায়নি।" : "Could not update stock."),
        );
        return;
      }
      setModal(null);
      setSelectedBalance(null);
      setNotice(isBn ? "স্টক ব্যালেন্স আপডেট হয়েছে।" : "Stock balance updated.");
      await load();
    } catch {
      setFormError(isBn ? "স্টক সংরক্ষণ করা যায়নি।" : "Could not update stock.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteBalance(balance: StockBalance) {
    const key = `${balance.locationId}:${balance.variantId}`;
    if (
      !window.confirm(
        isBn
          ? `${balance.variant.product.name} এর স্টক এন্ট্রি মুছে ফেলবেন?`
          : `Delete stock entry for ${balance.variant.product.name}?`,
      )
    ) {
      return;
    }
    setDeletingKey(key);
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/inventory/balances?locationId=${balance.locationId}&variantId=${balance.variantId}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      if (!response.ok) {
        setError(isBn ? "স্টক এন্ট্রি মুছে ফেলা যায়নি।" : "Could not delete stock entry.");
        return;
      }
      setNotice(isBn ? "স্টক এন্ট্রি মুছে ফেলা হয়েছে।" : "Stock entry deleted.");
      await load();
    } finally {
      setDeletingKey("");
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !data) return;
    setImporting(true);
    setError("");
    try {
      const rows = await importSpreadsheetFile(file);
      let imported = 0;
      for (const row of rows) {
        const sku = pickColumn(row, ["sku", "variantsku"]);
        const productName = pickColumn(row, ["product", "productname", "name"]);
        const locationName = pickColumn(row, ["location", "warehouse"]);
        const onHand = pickColumn(row, ["onhand", "quantity", "qty", "stock"]);
        const variant =
          data.variants.find(
            (item) =>
              (sku && item.sku?.toLowerCase() === sku.toLowerCase()) ||
              (productName &&
                item.product.name.toLowerCase() === productName.toLowerCase() &&
                (pickColumn(row, ["variant", "label"]) === "" ||
                  item.label.toLowerCase() ===
                    pickColumn(row, ["variant", "label"]).toLowerCase())),
          ) ?? null;
        const location =
          data.locations.find(
            (item) => item.name.toLowerCase() === locationName.toLowerCase(),
          ) ?? data.locations[0];
        if (!variant || !location || !/^\d{1,9}(?:\.\d{1,3})?$/.test(onHand)) continue;
        const response = await fetch(`/api/v1/shops/${shopId}/inventory/balances`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: location.id,
            variantId: variant.id,
            onHand,
            reason: "Imported stock balance",
          }),
        });
        if (response.ok) imported += 1;
      }
      setNotice(
        isBn ? `${imported} স্টক এন্ট্রি আমদানি হয়েছে।` : `Imported ${imported} stock row(s).`,
      );
      await load();
    } catch {
      setError(isBn ? "ফাইল আমদানি করা যায়নি।" : "Could not import the file.");
    } finally {
      setImporting(false);
    }
  }

  const balanceColumns = [
    { header: "Product", value: (row: StockBalance) => row.variant.product.name },
    { header: "Variant", value: (row: StockBalance) => row.variant.label },
    { header: "SKU", value: (row: StockBalance) => row.variant.sku ?? "" },
    { header: "Location", value: (row: StockBalance) => row.location.name },
    { header: "On hand", value: (row: StockBalance) => row.onHand },
    { header: "Reserved", value: (row: StockBalance) => row.reserved },
  ];

  const movementColumns = [
    { header: "Type", value: (row: StockMovement) => row.type },
    { header: "Product", value: (row: StockMovement) => row.variant.product.name },
    { header: "Variant", value: (row: StockMovement) => row.variant.label },
    { header: "Quantity", value: (row: StockMovement) => row.quantity },
    { header: "Reason", value: (row: StockMovement) => row.reason },
    { header: "Location", value: (row: StockMovement) => row.location.name },
    { header: "Date", value: (row: StockMovement) => row.createdAt.slice(0, 10) },
  ];

  const canWrite = Boolean(data?.canReceive || data?.canAdjust);

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "স্টক" : "Stock"}
        title={isBn ? "ইনভেন্টরি ও স্টক ট্র্যাকিং" : "Inventory & Stock Tracking"}
        subtitle={
          isBn
            ? "স্টক ব্যালেন্স তৈরি, সম্পাদনা, মুছে ফেলা ও প্রতিটি চলাচল ট্র্যাক করুন।"
            : "Create, edit, and delete stock balances while tracking every movement."
        }
        actions={
          <>
            <Button
              icon="upload"
              busy={importing}
              onClick={() => fileRef.current?.click()}
              variant="secondary"
            >
              {isBn ? "Excel আমদানি" : "Import Excel"}
            </Button>
            <input
              accept=".xlsx,.xls,.csv"
              hidden
              onChange={(event) => void importFile(event)}
              ref={fileRef}
              type="file"
            />
            <Button
              icon="download"
              onClick={() => {
                if (tab === "stock") {
                  void exportExcelSmart(
                    "inventory",
                    balanceColumns,
                    filteredBalances,
                    "Stock balances",
                  );
                } else {
                  void exportExcelSmart(
                    "inventory",
                    movementColumns,
                    filteredMovements,
                    "Stock movements",
                  );
                }
              }}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() => {
                if (tab === "stock") {
                  void exportPdf({
                    filename: "inventory",
                    title: isBn ? "ইনভেন্টরি রিপোর্ট" : "Inventory report",
                    columns: balanceColumns,
                    rows: filteredBalances,
                  });
                } else {
                  void exportPdf({
                    filename: "inventory",
                    title: isBn ? "স্টক চলাচল" : "Stock movements",
                    columns: movementColumns,
                    rows: filteredMovements,
                  });
                }
              }}
              variant="secondary"
            >
              PDF
            </Button>
            {canWrite ? (
              <Button icon="plus" onClick={openReceive}>
                {isBn ? "স্টক গ্রহণ / সমন্বয়" : "Receive / adjust stock"}
              </Button>
            ) : null}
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
          <div className="settings-tabs" role="tablist">
            <button
              aria-selected={tab === "stock"}
              className={`settings-tab${tab === "stock" ? " is-active" : ""}`}
              onClick={() => setTab("stock")}
              role="tab"
              type="button"
            >
              <Icon name="inventory" /> {isBn ? "স্টক তালিকা" : "Stock list"} (
              {data?.balances.length ?? 0})
            </button>
            <button
              aria-selected={tab === "tracking"}
              className={`settings-tab${tab === "tracking" ? " is-active" : ""}`}
              onClick={() => setTab("tracking")}
              role="tab"
              type="button"
            >
              <Icon name="chart" /> {isBn ? "স্টক ট্র্যাকিং" : "Stock tracking"} (
              {data?.movements.length ?? 0})
            </button>
          </div>

          <div className="panel">
            <div className="table-toolbar">
              <div className="toolbar-search">
                <Icon name="search" />
                <input
                  aria-label={isBn ? "স্টক খুঁজুন" : "Search stock"}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    isBn ? "পণ্য, SKU বা অবস্থান..." : "Product, SKU, or location..."
                  }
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
                {tab === "stock" ? (
                  <SearchableSelect
                    onChange={setFilterLocationId}
                    options={[
                      { value: "", label: isBn ? "সব অবস্থান" : "All locations" },
                      ...(data?.locations ?? []).map((location) => ({
                        value: location.id,
                        label: location.name,
                      })),
                    ]}
                    value={filterLocationId}
                  />
                ) : (
                  <SearchableSelect
                    onChange={setMovementFilter}
                    options={[
                      { value: "", label: isBn ? "সব ধরন" : "All types" },
                      { value: "RECEIPT", label: isBn ? "স্টক গ্রহণ" : "Receipt" },
                      { value: "ADJUSTMENT", label: isBn ? "সমন্বয়" : "Adjustment" },
                      { value: "SALE", label: isBn ? "বিক্রয়" : "Sale" },
                    ]}
                    value={movementFilter}
                  />
                )}
              </div>
            </div>
            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
            {notice ? <InlineNotice>{notice}</InlineNotice> : null}

            {loading && !data ? (
              <SkeletonTable rows={8} columns={6} />
            ) : tab === "stock" ? (
              filteredBalances.length === 0 ? (
                <EmptyState
                  icon="inventory"
                  title={isBn ? "কোনো স্টক নেই" : "No stock balances yet"}
                  description={
                    isBn
                      ? "পণ্য যোগ করুন এবং স্টক গ্রহণ করুন।"
                      : "Add products and receive stock to see balances here."
                  }
                  action={
                    canWrite ? (
                      <Button icon="plus" onClick={openReceive}>
                        {isBn ? "স্টক গ্রহণ" : "Receive stock"}
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{isBn ? "পণ্য" : "Product"}</th>
                        <th>{isBn ? "অবস্থান" : "Location"}</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "মজুত" : "On hand"}</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "সংরক্ষিত" : "Reserved"}</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "উপলব্ধ" : "Available"}</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBalances.map((balance) => {
                        const available = Number(balance.onHand) - Number(balance.reserved);
                        const key = `${balance.locationId}:${balance.variantId}`;
                        return (
                          <tr key={key}>
                            <td>
                              <div className="stock-cell">
                                <span className="stock-thumb">
                                  {balance.variant.product.imageRef ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      alt={balance.variant.product.name}
                                      src={balance.variant.product.imageRef}
                                    />
                                  ) : (
                                    <Icon name="image" />
                                  )}
                                </span>
                                <div>
                                  <strong>{balance.variant.product.name}</strong>
                                  <small>
                                    {balance.variant.label}
                                    {balance.variant.sku ? ` · ${balance.variant.sku}` : ""}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td>{balance.location.name}</td>
                            <td style={{ textAlign: "right", fontWeight: 600 }}>
                              {formatQuantity(balance.onHand, locale)} {balance.variant.unit}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              {formatQuantity(balance.reserved, locale)}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <Badge tone={available <= 5 ? "danger" : "success"}>
                                {formatQuantity(String(available), locale)}
                              </Badge>
                            </td>
                            <td>
                              {data?.canAdjust ? (
                                <div className="row-actions">
                                  <Button
                                    icon="edit"
                                    onClick={() => openEdit(balance)}
                                    variant="ghost"
                                  >
                                    {isBn ? "সম্পাদনা" : "Edit"}
                                  </Button>
                                  <Button
                                    busy={deletingKey === key}
                                    icon="trash"
                                    onClick={() => void deleteBalance(balance)}
                                    variant="ghost"
                                  >
                                    {isBn ? "মুছুন" : "Delete"}
                                  </Button>
                                </div>
                              ) : (
                                <span>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredMovements.length === 0 ? (
              <EmptyState
                icon="chart"
                title={isBn ? "কোনো স্টক চলাচল নেই" : "No stock movements yet"}
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isBn ? "ধরন" : "Type"}</th>
                      <th>{isBn ? "পণ্য" : "Product"}</th>
                      <th>{isBn ? "পরিমাণ" : "Quantity"}</th>
                      <th>{isBn ? "কারণ" : "Reason"}</th>
                      <th>{isBn ? "অবস্থান" : "Location"}</th>
                      <th>{isBn ? "সময়" : "Time"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.map((movement) => (
                      <tr key={movement.id}>
                        <td>
                          <Badge
                            tone={
                              movement.type === "RECEIPT"
                                ? "success"
                                : movement.type === "SALE"
                                  ? "info"
                                  : "warning"
                            }
                          >
                            {movement.type}
                          </Badge>
                        </td>
                        <td>
                          <strong>{movement.variant.product.name}</strong>
                          <small>{movement.variant.label}</small>
                        </td>
                        <td>
                          {Number(movement.quantity) > 0 ? "+" : ""}
                          {formatQuantity(movement.quantity, locale)} {movement.variant.unit}
                        </td>
                        <td>{movement.reason}</td>
                        <td>{movement.location.name}</td>
                        <td>{new Date(movement.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <Modal
        footer={
          <>
            <Button onClick={() => setModal(null)} type="button" variant="secondary">
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              busy={saving}
              form={modal === "edit" ? "stock-edit-form" : "stock-movement-form"}
              icon="save"
              type="submit"
            >
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModal(null)}
        open={modal === "receive"}
        subtitle={
          isBn
            ? "স্টক গ্রহণ করলে মজুত বাড়বে, সমন্বয় ধনাত্মক বা ঋণাত্মক হতে পারে।"
            : "Receipts add stock; adjustments may be positive or negative."
        }
        title={isBn ? "স্টক গ্রহণ / সমন্বয়" : "Receive / adjust stock"}
      >
        {data ? (
          <form className="auth-form" id="stock-movement-form" onSubmit={submitMovement}>
            <SearchableSelect
              label={isBn ? "অবস্থান" : "Location"}
              onChange={setLocationId}
              options={data.locations.map((location) => ({
                value: location.id,
                label: location.name,
              }))}
              value={locationId}
            />
            <SearchableSelect
              label={isBn ? "পণ্য ভ্যারিয়েন্ট" : "Product variant"}
              onChange={setVariantId}
              options={data.variants.map((variant) => ({
                value: variant.id,
                label: `${variant.product.name} — ${variant.label}`,
                meta: variant.sku ?? undefined,
              }))}
              value={variantId}
            />
            <div className="field">
              <label htmlFor="stock-type">{isBn ? "ধরন" : "Movement type"}</label>
              <select
                id="stock-type"
                onChange={(event) =>
                  setType(event.target.value as "RECEIPT" | "ADJUSTMENT")
                }
                value={type}
              >
                {data.canReceive ? (
                  <option value="RECEIPT">{isBn ? "স্টক গ্রহণ" : "Stock receipt"}</option>
                ) : null}
                {data.canAdjust ? (
                  <option value="ADJUSTMENT">{isBn ? "সমন্বয়" : "Stock adjustment"}</option>
                ) : null}
              </select>
            </div>
            <div className="field">
              <label htmlFor="stock-quantity">{isBn ? "পরিমাণ" : "Quantity"}</label>
              <input
                id="stock-quantity"
                inputMode="decimal"
                onChange={(event) => setQuantity(event.target.value)}
                placeholder={type === "ADJUSTMENT" ? "-2 or +5" : "10"}
                required
                value={quantity}
              />
            </div>
            <div className="field">
              <label htmlFor="stock-reason">{isBn ? "কারণ" : "Reason"}</label>
              <input
                id="stock-reason"
                onChange={(event) => setReason(event.target.value)}
                placeholder={isBn ? "নতুন চালান / ক্ষতি..." : "New delivery / damage..."}
                required
                value={reason}
              />
            </div>
            {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        footer={
          <>
            <Button onClick={() => setModal(null)} type="button" variant="secondary">
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button busy={saving} form="stock-edit-form" icon="save" type="submit">
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModal(null)}
        open={modal === "edit"}
        subtitle={
          selectedBalance
            ? `${selectedBalance.variant.product.name} · ${selectedBalance.location.name}`
            : undefined
        }
        title={isBn ? "স্টক ব্যালেন্স সম্পাদনা" : "Edit stock balance"}
      >
        <form className="auth-form" id="stock-edit-form" onSubmit={submitEdit}>
          <div className="field">
            <label htmlFor="stock-edit-on-hand">{isBn ? "নতুন মজুত" : "New on-hand quantity"}</label>
            <input
              autoFocus
              id="stock-edit-on-hand"
              inputMode="decimal"
              onChange={(event) => setQuantity(event.target.value)}
              required
              value={quantity}
            />
          </div>
          <div className="field">
            <label htmlFor="stock-edit-reason">{isBn ? "কারণ" : "Reason"}</label>
            <input
              id="stock-edit-reason"
              onChange={(event) => setReason(event.target.value)}
              required
              value={reason}
            />
          </div>
          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
        </form>
      </Modal>
    </section>
  );
}
