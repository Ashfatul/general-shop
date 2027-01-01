"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string };
type Location = { id: string; name: string; isDefault: boolean };
type PosProduct = {
  id: string;
  label: string;
  sku: string | null;
  unit: string;
  sellingPriceMinor: string;
  available: string;
  product: {
    name: string;
    nameBn: string | null;
    taxRateBps: number;
    taxInclusive: boolean;
  };
};
type PosData = {
  shop: { name: string; currency: string; timezone: string };
  locations: Location[];
  selectedLocationId: string | null;
  products: PosProduct[];
  error?: { message?: string };
};
type CartLine = { variantId: string; quantity: string };
type TenderDraft = { method: string; amount: string; reference: string };
type Receipt = {
  id: string;
  receiptNumber: string;
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  businessDate: string;
  lines: {
    id: string;
    productName: string;
    variantLabel: string;
    sku: string | null;
    unit: string;
    quantity: string;
    unitPriceMinor: string;
    taxMinor: string;
    lineTotalMinor: string;
  }[];
  tenders: { id: string; method: string; status: string; amountMinor: string }[];
};

function milliQuantity(value: string) {
  const match = value.trim().match(/^(\d{1,9})(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * BigInt(1000) + BigInt((match[2] ?? "").padEnd(3, "0"));
}

function quantityFromMilli(value: bigint) {
  const whole = value / BigInt(1000);
  const fraction = (value % BigInt(1000)).toString().padStart(3, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function moneyToMinor(value: string) {
  const match = value.trim().match(/^(\d{1,13})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return (BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0"))).toString();
}

function moneyFromMinor(value: bigint) {
  return `${value / BigInt(100)}.${(value % BigInt(100)).toString().padStart(2, "0")}`;
}

function roundHalfUp(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / BigInt(2)) / denominator;
}

function formatMoney(value: bigint, currency: string, locale: string) {
  const whole = value / BigInt(100);
  const fraction = (value % BigInt(100)).toString().padStart(2, "0");
  return `${currency} ${new Intl.NumberFormat(locale).format(Number(whole))}.${fraction}`;
}

function formatQuantity(value: string, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(Number(value));
}

type PendingTender = {
  id: string;
  saleId: string;
  method: string;
  amountMinor: string;
  reference: string | null;
  createdAt: string;
  sale: { receiptNumber: string; currency: string };
};

function TenderVerificationQueue({
  shopId,
  refreshKey,
}: {
  shopId: string;
  refreshKey: number;
}) {
  const { locale, t } = useLocale();
  const [tenders, setTenders] = useState<PendingTender[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [manualRefresh, setManualRefresh] = useState(0);

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();
    void fetch(`/api/v1/shops/${shopId}/payments/pending-tenders`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as {
          tenders?: PendingTender[];
          nextCursor?: string | null;
          error?: { message?: string };
        };
        if (response.status === 403) {
          setHasAccess(false);
          setTenders([]);
          setNextCursor(null);
          return;
        }
        if (!response.ok || !result.tenders) {
          throw new Error(result.error?.message || t("posPendingLoadFailed"));
        }
        setHasAccess(true);
        setTenders(result.tenders);
        setNextCursor(result.nextCursor ?? null);
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : t("posPendingLoadFailed"));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [shopId, refreshKey, manualRefresh, t]);

  async function resolveTender(tender: PendingTender, decision: "confirm" | "reject") {
    const reason = (reasons[tender.id] ?? "").trim();
    if (reason.length < 3 || reason.length > 500) {
      setError(t("posResolutionReasonRequired"));
      return;
    }
    setSavingId(tender.id);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/sales/${tender.saleId}/tenders/${tender.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason }),
        },
      );
      const result = (await response.json()) as { error?: { message?: string } };
      if (response.status === 403) {
        setHasAccess(false);
        setTenders([]);
        return;
      }
      if (!response.ok) {
        throw new Error(result.error?.message || t("posResolutionFailed"));
      }
      setTenders((current) => current.filter((entry) => entry.id !== tender.id));
      setReasons((current) => {
        const next = { ...current };
        delete next[tender.id];
        return next;
      });
    } catch (resolveError) {
      setError(resolveError instanceof Error ? resolveError.message : t("posResolutionFailed"));
    } finally {
      setSavingId("");
    }
  }

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    setError("");
    try {
      const query = new URLSearchParams({ limit: "50", cursor: nextCursor });
      const response = await fetch(
        `/api/v1/shops/${shopId}/payments/pending-tenders?${query}`,
        { cache: "no-store" },
      );
      const result = (await response.json()) as {
        tenders?: PendingTender[];
        nextCursor?: string | null;
        error?: { message?: string };
      };
      const nextTenders = result.tenders;
      if (response.status === 403) {
        setHasAccess(false);
        setTenders([]);
        setNextCursor(null);
        return;
      }
      if (!response.ok || !nextTenders) {
        throw new Error(result.error?.message || t("posPendingLoadFailed"));
      }
      setTenders((current) => [...current, ...nextTenders]);
      setNextCursor(result.nextCursor ?? null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("posPendingLoadFailed"));
    } finally {
      setLoadingMore(false);
    }
  }

  if (hasAccess === false) return null;

  return (
    <section className="store-setup-card catalog-card pos-payment-verification">
      <div className="catalog-list-heading">
        <h2>{t("posPendingPayments")}</h2>
        <button
          className="secondary-button"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setError("");
            setManualRefresh((current) => current + 1);
          }}
          type="button"
        >
          {t("posRefreshPayments")}
        </button>
      </div>
      {loading && <p className="catalog-muted">{t("catalogLoading")}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && tenders.length === 0 && !error && (
        <p className="catalog-muted">{t("posNoPendingPayments")}</p>
      )}
      {tenders.length > 0 && (
        <ul className="pos-pending-list">
          {tenders.map((tender) => (
            <li key={tender.id}>
              <div className="pos-pending-details">
                <strong>{tender.sale.receiptNumber}</strong>
                <span>
                  {tender.method === "MFS_MANUAL"
                    ? t("posManualDigital")
                    : tender.method === "BANK_TRANSFER_MANUAL"
                      ? t("posBankTransfer")
                      : tender.method === "CARD_EXTERNAL"
                        ? t("posExternalCard")
                        : tender.method === "CASH"
                          ? t("posCash")
                          : t("posOtherPayment")}
                </span>
                <span>{formatMoney(BigInt(tender.amountMinor), tender.sale.currency, locale)}</span>
                {tender.reference && <span>{t("posPaymentReference")}: {tender.reference}</span>}
                <time dateTime={tender.createdAt}>
                  {new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(tender.createdAt))}
                </time>
              </div>
              <label className="store-field">
                <span>{t("posResolutionReason")}</span>
                <input
                  maxLength={500}
                  minLength={3}
                  value={reasons[tender.id] ?? ""}
                  disabled={savingId === tender.id}
                  onChange={(event) => setReasons((current) => ({
                    ...current,
                    [tender.id]: event.target.value,
                  }))}
                />
              </label>
              <div className="pos-pending-actions">
                <button
                  className="primary-button"
                  disabled={savingId === tender.id}
                  onClick={() => void resolveTender(tender, "confirm")}
                  type="button"
                >
                  {t("posConfirmPayment")}
                </button>
                <button
                  className="secondary-button"
                  disabled={savingId === tender.id}
                  onClick={() => void resolveTender(tender, "reject")}
                  type="button"
                >
                  {t("posRejectPayment")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <button
          className="secondary-button"
          disabled={loadingMore}
          onClick={() => void loadMore()}
          type="button"
        >
          {loadingMore ? t("catalogLoading") : t("posLoadMorePayments")}
        </button>
      )}
    </section>
  );
}

export function PointOfSaleManager({ shops }: { shops: ShopOption[] }) {
  const { locale, t } = useLocale();
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [locationId, setLocationId] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<PosData | null>(null);
  const [cachedProducts, setCachedProducts] = useState<Map<string, PosProduct>>(new Map());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tenders, setTenders] = useState<TenderDraft[]>([
    { method: "CASH", amount: "", reference: "" },
  ]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (locationId) query.set("locationId", locationId);
    if (search.trim()) query.set("search", search.trim());
    void fetch(`/api/v1/shops/${shopId}/pos?${query}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as PosData;
        if (!response.ok) throw new Error(result.error?.message || t("posLoadFailed"));
        setData(result);
        setCachedProducts((current) => new Map([
          ...current,
          ...result.products.map((product) => [product.id, product] as const),
        ]));
        setLocationId((current) => current || result.selectedLocationId || "");
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : t("posLoadFailed"));
        setLoading(false);
      });
    return () => controller.abort();
  }, [shopId, locationId, search, refreshKey, t]);

  const productsById = cachedProducts;
  const totals = useMemo(() => {
    let subtotal = BigInt(0);
    let tax = BigInt(0);
    let total = BigInt(0);
    for (const line of cart) {
      const product = productsById.get(line.variantId);
      const quantity = milliQuantity(line.quantity);
      if (!product || !quantity) continue;
      const base = roundHalfUp(BigInt(product.sellingPriceMinor) * quantity, BigInt(1000));
      const lineTax = product.product.taxInclusive
        ? roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000 + product.product.taxRateBps))
        : roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000));
      subtotal += product.product.taxInclusive ? base - lineTax : base;
      tax += lineTax;
      total += product.product.taxInclusive ? base : base + lineTax;
    }
    return { subtotal, tax, total };
  }, [cart, productsById]);

  function changeCart(variantId: string, change: (line: CartLine | undefined) => CartLine | null) {
    setIdempotencyKey("");
    setCart((current) => {
      const existing = current.find((line) => line.variantId === variantId);
      const updated = change(existing);
      if (updated === null) return current.filter((line) => line.variantId !== variantId);
      if (existing) return current.map((line) => line.variantId === variantId ? updated : line);
      return [...current, updated];
    });
  }

  async function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !locationId || cart.length === 0 || totals.total <= BigInt(0)) return;
    const tenderPayload = tenders.map((tender) => ({
      method: tender.method,
      amountMinor: tender.amount.trim()
        ? moneyToMinor(tender.amount)
        : tenders.length === 1
          ? totals.total.toString()
          : null,
      reference: tender.reference.trim() || null,
    }));
    if (tenderPayload.some((tender) => !tender.amountMinor || BigInt(tender.amountMinor) <= BigInt(0))) {
      setError(t("posEnterTenderAmounts"));
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    const requestKey = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(requestKey);
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/sales`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": requestKey,
        },
        body: JSON.stringify({
          locationId,
          lines: cart.map((line) => ({ variantId: line.variantId, quantity: line.quantity })),
          tenders: tenderPayload,
        }),
      });
      const result = (await response.json()) as {
        sale?: Receipt;
        error?: { message?: string };
      };
      if (!response.ok || !result.sale) {
        setIdempotencyKey("");
        throw new Error(result.error?.message || t("posCheckoutFailed"));
      }
      setReceipt(result.sale);
      setCart([]);
      setTenders([{ method: "CASH", amount: "", reference: "" }]);
      setIdempotencyKey("");
      setNotice(t("posCheckoutSuccess"));
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t("posCheckoutFailed"));
    } finally {
      setSaving(false);
    }
  }

  if (shops.length === 0) {
    return <main className="module-page catalog-page"><h1>{t("sell")}</h1><p>{t("catalogNoShops")}</p></main>;
  }

  return (
    <main className="module-page catalog-page pos-page">
      <p className="eyebrow">{t("overview")}</p>
      <h1>{t("sell")}</h1>
      {shops.length > 1 && (
        <div className="store-field catalog-shop-select">
          <label htmlFor="pos-shop">{t("roleShopLabel")}</label>
          <select id="pos-shop" disabled={saving} value={shopId} onChange={(event) => {
            setShopId(event.target.value);
            setLocationId("");
            setData(null);
            setCachedProducts(new Map());
            setCart([]);
            setIdempotencyKey("");
            setLoading(true);
          }}>
            {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
          </select>
        </div>
      )}
      {notice && <p className="catalog-notice" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="pos-layout">
        <section className="store-setup-card catalog-card">
          <div className="catalog-list-heading pos-toolbar">
            <h2>{t("posProducts")}</h2>
            <div className="pos-filters">
              <div className="store-field">
                <label htmlFor="pos-location">{t("inventoryLocation")}</label>
                <select id="pos-location" disabled={saving} value={locationId} onChange={(event) => {
                  setLocationId(event.target.value);
                  setCart([]);
                  setIdempotencyKey("");
                  setLoading(true);
                }}>
                  {data?.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
              </div>
              <div className="store-field">
                <label htmlFor="pos-search">{t("catalogSearch")}</label>
                <input id="pos-search" disabled={saving} maxLength={100} value={search} onChange={(event) => {
                  setSearch(event.target.value);
                  setLoading(true);
                }} />
              </div>
            </div>
          </div>
          {loading && <p className="catalog-muted">{t("catalogLoading")}</p>}
          {data && data.products.length === 0 && <p className="catalog-muted">{t("posNoProducts")}</p>}
          {data && data.products.length > 0 && (
            <ul className="pos-product-grid">
              {data.products.map((product) => {
                const available = Number(product.available);
                const cartLine = cart.find((line) => line.variantId === product.id);
                return (
                  <li key={product.id}>
                    <strong>{locale === "bn" && product.product.nameBn ? product.product.nameBn : product.product.name}</strong>
                    <span>{product.label}{product.sku ? ` · ${product.sku}` : ""}</span>
                    <b>{formatMoney(BigInt(product.sellingPriceMinor), data.shop.currency, locale)}</b>
                    <small>{t("posAvailable")}: {formatQuantity(product.available, locale)} {product.unit}</small>
                    <button
                      className="secondary-button"
                      disabled={saving || available <= Number(cartLine?.quantity ?? 0)}
                      onClick={() => changeCart(product.id, (line) => ({
                        variantId: product.id,
                        quantity: line ? quantityFromMilli(milliQuantity(line.quantity)! + BigInt(1000)) : "1",
                      }))}
                      type="button"
                    >
                      {cartLine ? t("posAddAnother") : t("posAddToCart")}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="store-setup-card catalog-card pos-cart">
          <h2>{t("posCart")}</h2>
          {cart.length === 0 ? (
            <p className="catalog-muted">{t("posCartEmpty")}</p>
          ) : (
            <>
              <ul className="pos-cart-list">
                {cart.map((line) => {
                  const product = productsById.get(line.variantId);
                  if (!product) return null;
                  const quantity = milliQuantity(line.quantity) ?? BigInt(0);
                  const base = roundHalfUp(BigInt(product.sellingPriceMinor) * quantity, BigInt(1000));
                  const tax = product.product.taxInclusive
                    ? roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000 + product.product.taxRateBps))
                    : roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000));
                  const lineTotal = product.product.taxInclusive ? base : base + tax;
                  return (
                    <li key={line.variantId}>
                      <div>
                        <strong>{product.product.name} — {product.label}</strong>
                        <span>{formatMoney(lineTotal, data?.shop.currency ?? "", locale)}</span>
                      </div>
                      <div className="pos-quantity-control">
                        <button aria-label={t("posDecrease")} disabled={saving} onClick={() => {
                          const nextQuantity = quantity - BigInt(1000);
                          changeCart(line.variantId, () => nextQuantity <= BigInt(0)
                            ? null
                            : { ...line, quantity: (Number(nextQuantity) / 1000).toString() });
                        }} type="button">−</button>
                        <output aria-label={`${t("posQuantity")} ${product.product.name}`}>
                          {formatQuantity(line.quantity, locale)}
                        </output>
                        <button aria-label={t("posIncrease")} disabled={saving || Number(line.quantity) >= Number(product.available)} onClick={() => changeCart(line.variantId, () => ({
                          ...line,
                          quantity: quantityFromMilli(quantity + BigInt(1000)),
                        }))} type="button">+</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="pos-total-row"><span>{t("posSubtotal")}</span><strong>{formatMoney(totals.subtotal, data?.shop.currency ?? "", locale)}</strong></div>
              <div className="pos-total-row"><span>{t("posTax")}</span><strong>{formatMoney(totals.tax, data?.shop.currency ?? "", locale)}</strong></div>
              <div className="pos-total-row pos-grand-total"><span>{t("posTotal")}</span><strong>{formatMoney(totals.total, data?.shop.currency ?? "", locale)}</strong></div>
              <form className="pos-checkout-form" onSubmit={(event) => void submitSale(event)}>
                <div className="pos-tender-heading">
                  <strong>{t("posTenderMethod")}</strong>
                  {tenders.length < 10 && (
                    <button className="text-button" disabled={saving} onClick={() => {
                      setTenders((current) => current.map((tender) => ({
                        ...tender,
                        amount: tender.amount || (current.length === 1 ? moneyFromMinor(totals.total) : ""),
                      })).concat({ method: "CASH", amount: "", reference: "" }));
                      setIdempotencyKey("");
                    }} type="button">{t("posAddTender")}</button>
                  )}
                </div>
                {tenders.map((tender, index) => (
                  <div className="pos-tender-row" key={`tender-${index}`}>
                    <div className="store-field">
                      <label htmlFor={`pos-tender-method-${index}`}>{t("posTenderMethod")}</label>
                      <select id={`pos-tender-method-${index}`} disabled={saving} value={tender.method} onChange={(event) => {
                        setTenders((current) => current.map((entry, entryIndex) => entryIndex === index
                          ? { ...entry, method: event.target.value }
                          : entry));
                        setIdempotencyKey("");
                      }}>
                        <option value="CASH">{t("posCash")}</option>
                        <option value="MFS_MANUAL">{t("posManualDigital")}</option>
                        <option value="BANK_TRANSFER_MANUAL">{t("posBankTransfer")}</option>
                        <option value="CARD_EXTERNAL">{t("posExternalCard")}</option>
                      </select>
                    </div>
                    <div className="store-field">
                      <label htmlFor={`pos-tender-amount-${index}`}>{t("posTenderAmount")} ({data?.shop.currency ?? ""})</label>
                      <input
                        id={`pos-tender-amount-${index}`}
                        inputMode="decimal"
                        maxLength={16}
                        placeholder={tenders.length === 1 ? moneyFromMinor(totals.total) : undefined}
                        value={tender.amount}
                        disabled={saving}
                        onChange={(event) => {
                          setTenders((current) => current.map((entry, entryIndex) => entryIndex === index
                            ? { ...entry, amount: event.target.value }
                            : entry));
                          setIdempotencyKey("");
                        }}
                      />
                    </div>
                    {tender.method !== "CASH" && (
                      <div className="store-field">
                        <label htmlFor={`pos-tender-reference-${index}`}>{t("posPaymentReference")}</label>
                        <input
                          id={`pos-tender-reference-${index}`}
                          maxLength={120}
                          value={tender.reference}
                          disabled={saving}
                          onChange={(event) => {
                            setTenders((current) => current.map((entry, entryIndex) => entryIndex === index
                              ? { ...entry, reference: event.target.value }
                              : entry));
                            setIdempotencyKey("");
                          }}
                        />
                      </div>
                    )}
                    {tenders.length > 1 && (
                      <button className="text-button" disabled={saving} onClick={() => {
                        setTenders((current) => current.filter((_, entryIndex) => entryIndex !== index));
                        setIdempotencyKey("");
                      }} type="button">{t("posRemoveTender")}</button>
                    )}
                  </div>
                ))}
                {tenders.some((tender) => tender.method !== "CASH") && (
                  <p className="catalog-muted">{t("posPendingVerificationNote")}</p>
                )}
                <button className="primary-button" disabled={saving || cart.length === 0 || !locationId} type="submit">
                  {saving ? t("inventorySaving") : t("posCompleteSale")}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
      <TenderVerificationQueue key={`${shopId}:${refreshKey}`} shopId={shopId} refreshKey={refreshKey} />
      {receipt && (
        <section className="store-setup-card catalog-card pos-receipt" aria-labelledby="pos-receipt-heading">
          <div className="catalog-list-heading">
            <div>
              <p className="eyebrow">{t("posReceipt")}</p>
              <h2 id="pos-receipt-heading">{receipt.receiptNumber}</h2>
            </div>
            <button className="secondary-button" onClick={() => window.print()} type="button">{t("posPrintReceipt")}</button>
          </div>
          <p>{data?.shop.name} · {receipt.businessDate}</p>
          <ul className="pos-cart-list">
            {receipt.lines.map((line) => (
              <li key={line.id}>
                <div>
                  <strong>{line.productName} — {line.variantLabel}</strong>
                  <span>{formatQuantity(line.quantity, locale)} × {formatMoney(BigInt(line.unitPriceMinor), receipt.currency, locale)}</span>
                </div>
                <strong>{formatMoney(BigInt(line.lineTotalMinor), receipt.currency, locale)}</strong>
              </li>
            ))}
          </ul>
          <div className="pos-total-row pos-grand-total">
            <span>{t("posTotal")}</span>
            <strong>{formatMoney(BigInt(receipt.totalMinor), receipt.currency, locale)}</strong>
          </div>
          {receipt.tenders.some((tender) => tender.status === "PENDING_VERIFICATION") && (
            <p className="catalog-muted">{t("posPendingVerificationNote")}</p>
          )}
        </section>
      )}
    </main>
  );
}
