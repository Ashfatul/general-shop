"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string };
type LocationOption = { id: string; name: string; isDefault: boolean };
type VariantOption = {
  id: string;
  label: string;
  sku: string | null;
  unit: string;
  product: { name: string };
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
    product: { name: string };
  };
};
type StockMovement = {
  id: string;
  type: "RECEIPT" | "ADJUSTMENT";
  quantity: string;
  reason: string;
  createdAt: string;
  location: { name: string };
  variant: {
    label: string;
    unit: string;
    product: { name: string };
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
  const { locale, t } = useLocale();
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [data, setData] = useState<InventoryData | null>(null);
  const [locationId, setLocationId] = useState("");
  const [filterLocationId, setFilterLocationId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [type, setType] = useState<"RECEIPT" | "ADJUSTMENT">("RECEIPT");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!shopId) return;

    const controller = new AbortController();
    const query = filterLocationId ? `?locationId=${encodeURIComponent(filterLocationId)}` : "";
    void fetch(`/api/v1/shops/${shopId}/inventory${query}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as InventoryData;
        if (!response.ok) throw new Error(result.error?.message || t("inventoryLoadFailed"));
        setData(result);
        setLocationId((current) => current || result.locations[0]?.id || "");
        setVariantId((current) => current || result.variants[0]?.id || "");
        setType((current) => {
          if (current === "RECEIPT" && !result.canReceive && result.canAdjust) return "ADJUSTMENT";
          if (current === "ADJUSTMENT" && !result.canAdjust && result.canReceive) return "RECEIPT";
          return current;
        });
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : t("inventoryLoadFailed"));
      });
    return () => controller.abort();
  }, [shopId, filterLocationId, refreshKey, t]);

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !locationId || !variantId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/inventory/movements`, {
        method: "POST",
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
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || t("inventorySaveFailed"));
      setQuantity("");
      setReason("");
      setNotice(t("inventoryMovementSaved"));
      setRefreshKey((current) => current + 1);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t("inventorySaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  if (shops.length === 0) {
    return <main className="module-page catalog-page"><h1>{t("inventory")}</h1><p>{t("catalogNoShops")}</p></main>;
  }

  return (
    <main className="module-page catalog-page">
      <p className="eyebrow">{t("overview")}</p>
      <h1>{t("inventory")}</h1>
      <p className="module-note">{t("inventoryIntro")}</p>

      {shops.length > 1 && (
        <div className="store-field catalog-shop-select">
          <label htmlFor="inventory-shop">{t("roleShopLabel")}</label>
          <select id="inventory-shop" value={shopId} onChange={(event) => {
            setShopId(event.target.value);
            setLocationId("");
            setFilterLocationId("");
            setVariantId("");
            setData(null);
          }}>
            {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
          </select>
        </div>
      )}

      {notice && <p className="catalog-notice" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {data && (
        <>
          <section className="store-setup-card catalog-card">
            <h2>{t("inventoryPostMovement")}</h2>
            {data.locations.length === 0 || data.variants.length === 0 ? (
              <p className="catalog-muted">{t("inventoryNeedsCatalog")}</p>
            ) : (
              <form className="catalog-form-grid" onSubmit={(event) => void submitMovement(event)}>
                <div className="store-field">
                  <label htmlFor="inventory-location">{t("inventoryLocation")}</label>
                  <select id="inventory-location" required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                    {data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                  </select>
                </div>
                <div className="store-field">
                  <label htmlFor="inventory-variant">{t("inventoryVariant")}</label>
                  <select id="inventory-variant" required value={variantId} onChange={(event) => setVariantId(event.target.value)}>
                    {data.variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.product.name} — {variant.label}{variant.sku ? ` (${variant.sku})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="store-field">
                  <label htmlFor="inventory-type">{t("inventoryMovementType")}</label>
                  <select id="inventory-type" value={type} onChange={(event) => setType(event.target.value as "RECEIPT" | "ADJUSTMENT")}>
                    {data.canReceive && <option value="RECEIPT">{t("inventoryReceive")}</option>}
                    {data.canAdjust && <option value="ADJUSTMENT">{t("inventoryAdjust")}</option>}
                  </select>
                </div>
                <div className="store-field">
                  <label htmlFor="inventory-quantity">{t("inventoryQuantity")}</label>
                  <input
                    id="inventory-quantity"
                    inputMode="decimal"
                    maxLength={16}
                    placeholder={type === "ADJUSTMENT" ? t("inventoryAdjustmentHint") : undefined}
                    required
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                  />
                </div>
                <div className="store-field catalog-description-field">
                  <label htmlFor="inventory-reason">{t("inventoryReason")}</label>
                  <textarea id="inventory-reason" maxLength={500} minLength={3} required value={reason} onChange={(event) => setReason(event.target.value)} />
                </div>
                {(data.canReceive || data.canAdjust) && (
                  <div className="catalog-form-actions">
                    <button className="primary-button" disabled={saving} type="submit">
                      {saving ? t("inventorySaving") : t("inventoryPostMovement")}
                    </button>
                  </div>
                )}
              </form>
            )}
            {!data.canReceive && !data.canAdjust && <p className="catalog-muted">{t("inventoryNoWrite")}</p>}
          </section>

          <section className="store-setup-card catalog-card">
            <div className="catalog-list-heading">
              <h2>{t("inventoryBalances")}</h2>
              <div className="store-field">
                <label htmlFor="inventory-location-filter">{t("inventoryLocation")}</label>
                <select id="inventory-location-filter" value={filterLocationId} onChange={(event) => setFilterLocationId(event.target.value)}>
                  <option value="">{t("inventoryAllLocations")}</option>
                  {data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
              </div>
            </div>
            {data.balances.length === 0 ? (
              <p className="catalog-muted">{t("inventoryNoBalances")}</p>
            ) : (
              <ul className="catalog-product-list">
                {data.balances.map((balance) => (
                  <li className="catalog-product-record" key={`${balance.locationId}:${balance.variantId}`}>
                    <div className="catalog-product-row">
                      <div className="catalog-product-main">
                        <h3>{balance.variant.product.name} — {balance.variant.label}</h3>
                        <p>{balance.location.name}{balance.variant.sku ? ` · ${balance.variant.sku}` : ""}</p>
                      </div>
                      <div className="catalog-product-price">
                        <strong>{formatQuantity(balance.onHand, locale)} {balance.variant.unit}</strong>
                        <span>{t("inventoryOnHand")}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="store-setup-card catalog-card">
            <h2>{t("inventoryRecentMovements")}</h2>
            {data.movements.length === 0 ? (
              <p className="catalog-muted">{t("inventoryNoMovements")}</p>
            ) : (
              <ul className="catalog-product-list">
                {data.movements.map((movement) => (
                  <li className="catalog-product-record" key={movement.id}>
                    <div className="catalog-product-row">
                      <div className="catalog-product-main">
                        <h3>{movement.variant.product.name} — {movement.variant.label}</h3>
                        <p>{movement.type === "RECEIPT" ? t("inventoryReceive") : t("inventoryAdjust")} · {movement.location.name} · {movement.reason}</p>
                      </div>
                      <div className="catalog-product-price">
                        <strong>{formatQuantity(movement.quantity, locale)} {movement.variant.unit}</strong>
                        <span>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(movement.createdAt))}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
