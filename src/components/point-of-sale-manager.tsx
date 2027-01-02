"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  Modal,
  SearchableSelect,
  Skeleton,
  formatMinor,
} from "@/components/ui";
import { useActiveShopId, useWorkspace } from "@/components/workspace-provider";

type ShopOption = { id: string; name: string; currency: string };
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
    imageRef: string | null;
    taxRateBps: number;
    taxInclusive: boolean;
    category: { id: string; name: string } | null;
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
  discountMinor?: string;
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
  tenders: { id: string; method: string; status: string; amountMinor: string; reference?: string | null }[];
};
type PendingTender = {
  id: string;
  saleId: string;
  method: string;
  amountMinor: string;
  reference: string | null;
  createdAt: string;
  sale: { receiptNumber: string; currency: string };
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

function formatQuantity(value: string, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(Number(value));
}

const methodLabels: Record<string, { en: string; bn: string }> = {
  CASH: { en: "Cash", bn: "নগদ" },
  MFS_MANUAL: { en: "Mobile banking", bn: "মোবাইল ব্যাংকিং" },
  BANK_TRANSFER_MANUAL: { en: "Bank transfer", bn: "ব্যাংক ট্রান্সফার" },
  CARD_EXTERNAL: { en: "Card", bn: "কার্ড" },
  OTHER: { en: "Other", bn: "অন্যান্য" },
};

function printReceipt(receipt: Receipt, shopName: string) {
  const win = window.open("", "_blank", "width=420,height=660");
  if (!win) return;
  const rows = receipt.lines
    .map(
      (line) =>
        `<tr><td>${line.productName}${line.variantLabel && line.variantLabel !== "Default" ? ` (${line.variantLabel})` : ""} × ${line.quantity}</td><td style="text-align:right">${formatMinor(line.lineTotalMinor, receipt.currency)}</td></tr>`,
    )
    .join("");
  win.document.write(`<!doctype html><html><head><title>${receipt.receiptNumber}</title>
  <style>body{font-family:ui-monospace,SFMono-Regular,monospace;padding:18px;color:#111;max-width:340px;margin:auto}h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse;font-size:12px}td{padding:4px 0;vertical-align:top}.meta{font-size:11px;color:#555;margin-bottom:12px}.row{display:flex;justify-content:space-between;font-size:12px;padding:3px 0}.total{font-weight:700;font-size:15px;border-top:1px dashed #999;margin-top:8px;padding-top:8px}hr{border:0;border-top:1px dashed #bbb;margin:10px 0}</style></head><body>
  <h1>${shopName}</h1>
  <div class="meta">Receipt ${receipt.receiptNumber} · ${receipt.businessDate}</div>
  <table>${rows}</table><hr/>
  <div class="row"><span>Subtotal</span><span>${formatMinor(receipt.subtotalMinor, receipt.currency)}</span></div>
  <div class="row"><span>Tax</span><span>${formatMinor(receipt.taxMinor, receipt.currency)}</span></div>
  <div class="row"><span>Discount</span><span>${formatMinor(receipt.discountMinor ?? "0", receipt.currency)}</span></div>
  <div class="row total"><span>Total</span><span>${formatMinor(receipt.totalMinor, receipt.currency)}</span></div>
  <hr/><div class="meta">${receipt.tenders.map((tender) => `${tender.method.replaceAll("_", " ")} ${formatMinor(tender.amountMinor, receipt.currency)} (${tender.status})`).join("<br/>")}</div>
  <script>window.onload=()=>{window.print()}</script></body></html>`);
  win.document.close();
}

function TenderVerificationPanel({
  shopId,
  refreshKey,
  onClose,
}: {
  shopId: string;
  refreshKey: number;
  onClose: () => void;
}) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [tenders, setTenders] = useState<PendingTender[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/payments/pending-tenders?limit=50`, {
        cache: "no-store",
      });
      const result = (await response.json()) as {
        tenders?: PendingTender[];
        error?: { message?: string };
      };
      if (response.status === 403) {
        setHasAccess(false);
        setTenders([]);
        return;
      }
      if (!response.ok || !result.tenders) {
        throw new Error(result.error?.message || (isBn ? "পেন্ডিং পেমেন্ট লোড করা যায়নি।" : "Could not load pending payments."));
      }
      setHasAccess(true);
      setTenders(result.tenders);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : isBn ? "পেন্ডিং পেমেন্ট লোড করা যায়নি।" : "Could not load pending payments.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function resolve(tender: PendingTender, decision: "confirm" | "reject") {
    const reason = (reasons[tender.id] ?? "").trim();
    if (reason.length < 3) {
      setError(isBn ? "কারণ কমপক্ষে ৩ অক্ষরের হতে হবে।" : "Enter a reason of at least 3 characters.");
      return;
    }
    setSavingId(tender.id);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/sales/${tender.saleId}/tenders/${tender.id}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason }),
        },
      );
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || (isBn ? "সমাধান করা যায়নি।" : "Could not resolve payment."));
      setTenders((current) => current.filter((entry) => entry.id !== tender.id));
    } catch (resolveError) {
      setError(resolveError instanceof Error ? resolveError.message : isBn ? "সমাধান করা যায়নি।" : "Could not resolve payment.");
    } finally {
      setSavingId("");
    }
  }

  if (hasAccess === false) {
    return (
      <EmptyState
        icon="lock"
        title={isBn ? "পেমেন্ট যাচাইয়ের অনুমতি নেই" : "No permission to verify payments"}
        description={isBn ? "আপনার রোলে payments.verify পারমিশন নেই।" : "Your role does not include the payments.verify permission."}
      />
    );
  }

  return (
    <div className="pos-pending-panel">
      {loading ? (
        <div className="pos-pending-list">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton height={88} key={index} radius={12} />
          ))}
        </div>
      ) : error ? (
        <InlineNotice kind="error">{error}</InlineNotice>
      ) : tenders.length === 0 ? (
        <EmptyState icon="check" title={isBn ? "কোনো পেন্ডিং পেমেন্ট নেই" : "No pending payments"} />
      ) : (
        <ul className="pos-pending-list">
          {tenders.map((tender) => (
            <li key={tender.id}>
              <div className="pos-pending-details">
                <strong>{tender.sale.receiptNumber}</strong>
                <Badge tone="warning">
                  {isBn ? methodLabels[tender.method]?.bn ?? tender.method : methodLabels[tender.method]?.en ?? tender.method}
                </Badge>
                <span>{formatMinor(tender.amountMinor, tender.sale.currency, isBn ? "bn-BD" : "en-US")}</span>
                {tender.reference ? <span>Ref: {tender.reference}</span> : null}
                <time dateTime={tender.createdAt}>
                  {new Intl.DateTimeFormat(isBn ? "bn-BD" : "en-US", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(tender.createdAt))}
                </time>
              </div>
              <div className="field">
                <input
                  aria-label={isBn ? "কারণ" : "Resolution reason"}
                  disabled={savingId === tender.id}
                  maxLength={500}
                  minLength={3}
                  onChange={(event) =>
                    setReasons((current) => ({ ...current, [tender.id]: event.target.value }))
                  }
                  placeholder={isBn ? "যাচাইয়ের কারণ লিখুন..." : "Resolution reason..."}
                  value={reasons[tender.id] ?? ""}
                />
              </div>
              <div className="pos-pending-actions">
                <Button
                  busy={savingId === tender.id}
                  icon="check"
                  onClick={() => void resolve(tender, "confirm")}
                >
                  {isBn ? "নিশ্চিত করুন" : "Confirm"}
                </Button>
                <Button
                  disabled={savingId === tender.id}
                  icon="x"
                  onClick={() => void resolve(tender, "reject")}
                  variant="secondary"
                >
                  {isBn ? "বাতিল করুন" : "Reject"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="modal-inline-actions">
        <Button icon="refresh" onClick={() => void load()} variant="ghost">
          {isBn ? "রিফ্রেশ" : "Refresh"}
        </Button>
        <Button onClick={onClose} variant="secondary">
          {isBn ? "বন্ধ" : "Close"}
        </Button>
      </div>
    </div>
  );
}

export function PointOfSaleManager({ shops }: { shops: ShopOption[] }) {
  const { locale, setLocale } = useLocale();
  const isBn = locale === "bn";
  const { account } = useWorkspace();
  const [shopId, selectShop] = useActiveShopId(shops);
  const activeShop = shops.find((shop) => shop.id === shopId) ?? shops[0] ?? null;
  const [locationId, setLocationId] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<PosData | null>(null);
  const [cachedProducts, setCachedProducts] = useState<Map<string, PosProduct>>(new Map());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tenders, setTenders] = useState<TenderDraft[]>([
    { method: "CASH", amount: "", reference: "" },
  ]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptQr, setReceiptQr] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("name");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (locationId) query.set("locationId", locationId);
    if (search.trim()) query.set("search", search.trim());
    setLoading(true);
    setError("");
    void fetch(`/api/v1/shops/${shopId}/pos?${query}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as PosData;
        if (!response.ok) {
          throw new Error(
            result.error?.message ?? (isBn ? "POS লোড করা যায়নি।" : "Could not load POS."),
          );
        }
        setData(result);
        setCachedProducts(
          (current) =>
            new Map([
              ...current,
              ...result.products.map((product) => [product.id, product] as const),
            ]),
        );
        setLocationId((current) =>
          result.locations.some((location) => location.id === current)
            ? current
            : result.selectedLocationId ?? result.locations[0]?.id ?? "",
        );
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : isBn ? "POS লোড করা যায়নি।" : "Could not load POS.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [shopId, locationId, search, refreshKey, isBn]);

  useEffect(() => {
    if (!receipt) {
      setReceiptQr("");
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(
      JSON.stringify({ receipt: receipt.receiptNumber, total: receipt.totalMinor, date: receipt.businessDate }),
      { margin: 1, width: 180 },
    )
      .then((url) => {
        if (!cancelled) setReceiptQr(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [receipt]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const productsById = cachedProducts;
  const currency = data?.shop.currency ?? activeShop?.currency ?? "BDT";

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of data?.products ?? []) {
      if (product.product.category) map.set(product.product.category.id, product.product.category.name);
    }
    return [...map.entries()];
  }, [data?.products]);

  const visibleProducts = useMemo(() => {
    const list = [...(data?.products ?? [])];
    const filtered = categoryFilter
      ? list.filter((product) => product.product.category?.id === categoryFilter)
      : list;
    if (sort === "price-asc") {
      filtered.sort((a, b) => Number(a.sellingPriceMinor) - Number(b.sellingPriceMinor));
    } else if (sort === "price-desc") {
      filtered.sort((a, b) => Number(b.sellingPriceMinor) - Number(a.sellingPriceMinor));
    } else if (sort === "stock") {
      filtered.sort((a, b) => Number(b.available) - Number(a.available));
    } else {
      filtered.sort((a, b) => a.product.name.localeCompare(b.product.name));
    }
    return filtered;
  }, [data?.products, categoryFilter, sort]);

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
        ? roundHalfUp(
            base * BigInt(product.product.taxRateBps),
            BigInt(10_000 + product.product.taxRateBps),
          )
        : roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000));
      subtotal += product.product.taxInclusive ? base - lineTax : base;
      tax += lineTax;
      total += product.product.taxInclusive ? base : base + lineTax;
    }
    return { subtotal, tax, total };
  }, [cart, productsById]);

  const paidTotal = useMemo(() => {
    return tenders.reduce((sum, tender) => {
      const minor = tender.amount.trim() ? moneyToMinor(tender.amount) : null;
      return sum + BigInt(minor && /^\d+$/.test(minor) ? minor : "0");
    }, BigInt(0));
  }, [tenders]);

  const changeDue = paidTotal > totals.total ? paidTotal - totals.total : BigInt(0);

  function changeCart(variantId: string, change: (line: CartLine | undefined) => CartLine | null) {
    setIdempotencyKey("");
    setCart((current) => {
      const existing = current.find((line) => line.variantId === variantId);
      const updated = change(existing);
      if (updated === null) return current.filter((line) => line.variantId !== variantId);
      if (existing) {
        return current.map((line) => (line.variantId === variantId ? updated : line));
      }
      return [...current, updated];
    });
  }

  function addToCart(product: PosProduct) {
    const available = Number(product.available);
    if (available <= 0) return;
    changeCart(product.id, (line) => {
      const current = line ? milliQuantity(line.quantity) ?? BigInt(0) : BigInt(0);
      if (Number(current) / 1000 >= available) return line ?? { variantId: product.id, quantity: "1" };
      return { variantId: product.id, quantity: quantityFromMilli(current + BigInt(1000)) };
    });
  }

  function setCartQuantity(product: PosProduct, next: bigint) {
    const available = Number(product.available);
    if (next <= BigInt(0)) {
      changeCart(product.id, () => null);
      return;
    }
    if (Number(next) / 1000 > available) return;
    changeCart(product.id, () => ({ variantId: product.id, quantity: quantityFromMilli(next) }));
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
    if (
      tenderPayload.some(
        (tender) => !tender.amountMinor || BigInt(tender.amountMinor) <= BigInt(0),
      )
    ) {
      setError(isBn ? "পেমেন্টের পরিমাণ সঠিকভাবে লিখুন।" : "Enter valid tender amounts.");
      return;
    }
    if (paidTotal > BigInt(0) && paidTotal < totals.total) {
      setError(
        isBn
          ? "পরিশোধিত পরিমাণ মোটের চেয়ে কম।"
          : "Paid amount is less than the order total.",
      );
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
        credentials: "same-origin",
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
        throw new Error(result.error?.message ?? (isBn ? "চেকআউট ব্যর্থ হয়েছে।" : "Checkout failed."));
      }
      setReceipt(result.sale);
      setCart([]);
      setTenders([{ method: "CASH", amount: "", reference: "" }]);
      setIdempotencyKey("");
      setNotice(isBn ? "বিক্রয় সম্পন্ন হয়েছে।" : "Sale completed.");
      setRefreshKey((current) => current + 1);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : isBn
            ? "চেকআউট ব্যর্থ হয়েছে।"
            : "Checkout failed.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (shops.length === 0) {
    return (
      <main className="pos-shell">
        <div className="pos-empty">
          <EmptyState
            icon="store"
            title={isBn ? "কোনো সক্রিয় স্টোর নেই" : "No active store yet"}
            description={
              isBn
                ? "বিক্রয় শুরু করতে প্রথমে একটি স্টোর তৈরি করুন।"
                : "Create a store first to start selling."
            }
            action={
              <Link className="primary-button" href="/onboarding">
                <Icon className="button-icon" name="plus" />
                <span>{isBn ? "স্টোর তৈরি করুন" : "Create store"}</span>
              </Link>
            }
          />
        </div>
      </main>
    );
  }

  return (
    <main className="pos-shell">
      <header className="pos-topbar">
        <div className="pos-topbar-left">
          <Link className="pos-brand" href="/dashboard">
            <span className="brand-mark">
              <Icon name="store" />
            </span>
            <span className="pos-brand-name">{isBn ? "পয়েন্ট অফ সেল" : "Point of Sale"}</span>
          </Link>
          {shops.length > 1 ? (
            <SearchableSelect
              onChange={(value) => {
                selectShop(value);
                setLocationId("");
                setData(null);
                setCachedProducts(new Map());
                setCart([]);
                setCategoryFilter("");
                setIdempotencyKey("");
              }}
              options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
              value={shopId}
            />
          ) : (
            <span className="pos-shop-chip">{data?.shop.name ?? activeShop?.name}</span>
          )}
          {data && data.locations.length > 1 ? (
            <SearchableSelect
              onChange={(value) => {
                setLocationId(value);
                setCart([]);
                setIdempotencyKey("");
              }}
              options={data.locations.map((location) => ({
                value: location.id,
                label: location.name,
              }))}
              value={locationId}
            />
          ) : null}
        </div>
        <div className="pos-topbar-actions">
          <Button
            icon="clock"
            onClick={() => setPendingOpen(true)}
            variant="ghost"
          >
            {isBn ? "পেন্ডিং পেমেন্ট" : "Pending payments"}
          </Button>
          <Button
            icon="language"
            onClick={() => setLocale(isBn ? "en" : "bn")}
            variant="ghost"
          >
            {isBn ? "English" : "বাংলা"}
          </Button>
          <Link className="pos-icon-link" href="/orders" title={isBn ? "অর্ডার" : "Orders"}>
            <Icon name="orders" />
          </Link>
          <Link className="pos-icon-link" href="/dashboard" title={isBn ? "ড্যাশবোর্ড" : "Dashboard"}>
            <Icon name="dashboard" />
          </Link>
          <span className="pos-user-chip">
            <span className="user-avatar">
              {(account?.name ?? account?.email ?? "U").slice(0, 2).toUpperCase()}
            </span>
          </span>
        </div>
      </header>

      <div className="pos-workspace">
        <section className="pos-catalog">
          <div className="pos-catalog-toolbar">
            <div style={{ display: "flex", alignItems: "center", gap: "10px", width: "100%" }}>
              <div className="toolbar-search pos-search" style={{ flex: 1, minWidth: 0 }}>
                <Icon name="search" />
                <input
                  aria-label={isBn ? "পণ্য খুঁজুন" : "Search products"}
                  disabled={saving}
                  maxLength={100}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={
                    isBn
                      ? "নাম, SKU বা বারকোড... (F2)"
                      : "Name, SKU, or barcode... (F2)"
                  }
                  ref={searchRef}
                  value={search}
                />
                {search ? (
                  <button
                    aria-label={isBn ? "মুছুন" : "Clear search"}
                    className="pos-clear"
                    onClick={() => setSearch("")}
                    type="button"
                  >
                    <Icon name="x" />
                  </button>
                ) : null}
              </div>
              <button
                className="secondary-button"
                disabled={cart.length === 0 || saving}
                onClick={() => {
                  setCart([]);
                  setError("");
                  setNotice("");
                }}
                style={{ flexShrink: 0, whiteSpace: "nowrap" }}
                type="button"
              >
                {isBn ? "কার্ট খালি করুন" : "Clear cart"}
              </button>
            </div>
            <div className="pos-filter-row">
              <button
                className={`pos-chip${categoryFilter === "" ? " is-active" : ""}`}
                onClick={() => setCategoryFilter("")}
                type="button"
              >
                {isBn ? "সব" : "All"}
              </button>
              {categories.map(([id, name]) => (
                <button
                  className={`pos-chip${categoryFilter === id ? " is-active" : ""}`}
                  key={id}
                  onClick={() => setCategoryFilter(id)}
                  type="button"
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="pos-sort-row">
              <span className="pos-section-label">
                <Icon name="sort" /> {isBn ? "সাজান" : "Sort"}
              </span>
              <SearchableSelect
                onChange={setSort}
                options={[
                  { value: "name", label: isBn ? "নাম A–Z" : "Name A–Z" },
                  { value: "price-asc", label: isBn ? "দাম কম–বেশি" : "Price low–high" },
                  { value: "price-desc", label: isBn ? "দাম বেশি–কম" : "Price high–low" },
                  { value: "stock", label: isBn ? "স্টক বেশি" : "Most in stock" },
                ]}
                value={sort}
              />
            </div>
          </div>

          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

          <div className="pos-products-scroll">
            {loading && !data ? (
              <div className="pos-product-grid">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div className="pos-product-card" key={index}>
                    <Skeleton height={120} radius={12} />
                    <Skeleton height={14} width="75%" />
                    <Skeleton height={12} width="45%" />
                  </div>
                ))}
              </div>
            ) : visibleProducts.length === 0 ? (
              <EmptyState
                icon="products"
                title={isBn ? "কোনো পণ্য পাওয়া যায়নি" : "No products found"}
                description={
                  isBn
                    ? "অন্য অনুসন্ধান বা ক্যাটাগরি চেষ্টা করুন, অথবা পণ্য যোগ করুন।"
                    : "Try another search or category, or add products to the catalog."
                }
                action={
                  <Link className="secondary-button" href="/products">
                    <Icon className="button-icon" name="products" />
                    <span>{isBn ? "পণ্য পরিচালনা" : "Manage products"}</span>
                  </Link>
                }
              />
            ) : (
              <div className="pos-product-grid">
                {visibleProducts.map((product) => {
                  const available = Number(product.available);
                  const cartLine = cart.find((line) => line.variantId === product.id);
                  const inCart = Number(cartLine?.quantity ?? 0);
                  const displayName =
                    isBn && product.product.nameBn ? product.product.nameBn : product.product.name;
                  return (
                    <button
                      className={`pos-product-card${available <= 0 ? " is-out" : ""}${cartLine ? " is-selected" : ""}`}
                      disabled={saving || available <= 0}
                      key={product.id}
                      onClick={() => addToCart(product)}
                      type="button"
                    >
                      <div className="pos-product-thumb">
                        {product.product.imageRef ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img alt={displayName} src={product.product.imageRef} />
                        ) : (
                          <span className="pos-product-placeholder" aria-hidden="true">
                            <Icon name="image" />
                          </span>
                        )}
                        {cartLine ? <span className="pos-cart-badge">{inCart}</span> : null}
                        {available <= 0 ? (
                          <span className="pos-out-label">
                            {isBn ? "স্টক নেই" : "Out of stock"}
                          </span>
                        ) : null}
                      </div>
                      <div className="pos-product-body">
                        <strong>{displayName}</strong>
                        <small>
                          {product.label}
                          {product.sku ? ` · ${product.sku}` : ""}
                        </small>
                        <div className="pos-product-foot">
                          <span>{formatMinor(product.sellingPriceMinor, currency, isBn ? "bn-BD" : "en-US")}</span>
                          <Badge tone={available <= 5 ? "warning" : "neutral"}>
                            {formatQuantity(product.available, locale)} {product.unit}
                          </Badge>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <aside className="pos-cart-panel">
          <div className="pos-cart-head">
            <div>
              <p className="eyebrow">{isBn ? "কারেন্ট অর্ডার" : "Current order"}</p>
              <h2>{isBn ? "কার্ট" : "Cart"}</h2>
            </div>
            {cart.length > 0 ? (
              <Button
                icon="trash"
                onClick={() => {
                  setCart([]);
                  setIdempotencyKey("");
                }}
                variant="ghost"
              >
                {isBn ? "খালি" : "Clear"}
              </Button>
            ) : null}
          </div>

          {cart.length === 0 ? (
            <div className="pos-cart-empty">
              <EmptyState
                icon="sell"
                title={isBn ? "কার্ট খালি" : "Cart is empty"}
                description={
                  isBn
                    ? "বিক্রয় যোগ করতে বাম দিক থেকে পণ্যে ক্লিক করুন।"
                    : "Tap a product on the left to add it to the order."
                }
              />
            </div>
          ) : (
            <ul className="pos-cart-list">
              {cart.map((line) => {
                const product = productsById.get(line.variantId);
                if (!product) return null;
                const quantity = milliQuantity(line.quantity) ?? BigInt(0);
                const base = roundHalfUp(
                  BigInt(product.sellingPriceMinor) * quantity,
                  BigInt(1000),
                );
                const lineTax = product.product.taxInclusive
                  ? roundHalfUp(
                      base * BigInt(product.product.taxRateBps),
                      BigInt(10_000 + product.product.taxRateBps),
                    )
                  : roundHalfUp(base * BigInt(product.product.taxRateBps), BigInt(10_000));
                const lineTotal = product.product.taxInclusive ? base : base + lineTax;
                return (
                  <li key={line.variantId}>
                    <div className="pos-cart-line-top">
                      <div>
                        <strong>{product.product.name}</strong>
                        <small>
                          {product.label} ·{" "}
                          {formatMinor(product.sellingPriceMinor, currency, isBn ? "bn-BD" : "en-US")}
                        </small>
                      </div>
                      <button
                        aria-label={isBn ? "সরান" : "Remove"}
                        className="icon-button"
                        disabled={saving}
                        onClick={() => changeCart(line.variantId, () => null)}
                        type="button"
                      >
                        <Icon name="x" />
                      </button>
                    </div>
                    <div className="pos-cart-line-bottom">
                      <div className="pos-quantity-control">
                        <button
                          aria-label={isBn ? "কমান" : "Decrease"}
                          disabled={saving}
                          onClick={() => setCartQuantity(product, quantity - BigInt(1000))}
                          type="button"
                        >
                          <Icon name="minus" />
                        </button>
                        <output>
                          {formatQuantity(line.quantity, locale)} {product.unit}
                        </output>
                        <button
                          aria-label={isBn ? "বাড়ান" : "Increase"}
                          disabled={saving || Number(line.quantity) >= Number(product.available)}
                          onClick={() => setCartQuantity(product, quantity + BigInt(1000))}
                          type="button"
                        >
                          <Icon name="plus" />
                        </button>
                      </div>
                      <strong>{formatMinor(lineTotal, currency, isBn ? "bn-BD" : "en-US")}</strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form className="pos-checkout" onSubmit={(event) => void submitSale(event)}>
            <div className="pos-summary">
              <div>
                <span>{isBn ? "সাবটোটাল" : "Subtotal"}</span>
                <strong>{formatMinor(totals.subtotal, currency, isBn ? "bn-BD" : "en-US")}</strong>
              </div>
              <div>
                <span>{isBn ? "ট্যাক্স" : "Tax"}</span>
                <strong>{formatMinor(totals.tax, currency, isBn ? "bn-BD" : "en-US")}</strong>
              </div>
              <div className="pos-grand-total">
                <span>{isBn ? "সর্বমোট" : "Total"}</span>
                <strong>{formatMinor(totals.total, currency, isBn ? "bn-BD" : "en-US")}</strong>
              </div>
            </div>

            <div className="pos-tenders">
              <div className="pos-tender-heading">
                <strong>{isBn ? "পেমেন্ট" : "Payment"}</strong>
                {tenders.length < 5 ? (
                  <Button
                    disabled={saving}
                    icon="plus"
                    onClick={() => {
                      setTenders((current) =>
                        current
                          .map((tender) => ({
                            ...tender,
                            amount:
                              tender.amount ||
                              (current.length === 1 ? moneyFromMinor(totals.total) : ""),
                          }))
                          .concat({ method: "CASH", amount: "", reference: "" }),
                      );
                      setIdempotencyKey("");
                    }}
                    variant="ghost"
                  >
                    {isBn ? "স্প্লিট" : "Split"}
                  </Button>
                ) : null}
              </div>
              {tenders.map((tender, index) => (
                <div className="pos-tender" key={`tender-${index}`}>
                  <div className="pos-tender-methods">
                    {["CASH", "MFS_MANUAL", "BANK_TRANSFER_MANUAL", "CARD_EXTERNAL"].map(
                      (method) => (
                        <button
                          className={`pos-chip${tender.method === method ? " is-active" : ""}`}
                          disabled={saving}
                          key={method}
                          onClick={() => {
                            setTenders((current) =>
                              current.map((entry, entryIndex) =>
                                entryIndex === index ? { ...entry, method } : entry,
                              ),
                            );
                            setIdempotencyKey("");
                          }}
                          type="button"
                        >
                          {isBn ? methodLabels[method]?.bn : methodLabels[method]?.en}
                        </button>
                      ),
                    )}
                  </div>
                  <div className="pos-tender-inputs">
                    <div className="field">
                      <label htmlFor={`pos-tender-amount-${index}`}>
                        {isBn ? "পরিমাণ" : "Amount"} ({currency})
                      </label>
                      <input
                        disabled={saving}
                        id={`pos-tender-amount-${index}`}
                        inputMode="decimal"
                        maxLength={16}
                        onChange={(event) => {
                          setTenders((current) =>
                            current.map((entry, entryIndex) =>
                              entryIndex === index
                                ? { ...entry, amount: event.target.value }
                                : entry,
                            ),
                          );
                          setIdempotencyKey("");
                        }}
                        placeholder={
                          tenders.length === 1 ? moneyFromMinor(totals.total) : "0.00"
                        }
                        value={tender.amount}
                      />
                    </div>
                    {tender.method !== "CASH" ? (
                      <div className="field">
                        <label htmlFor={`pos-tender-ref-${index}`}>
                          {isBn ? "রেফারেন্স" : "Reference"}
                        </label>
                        <input
                          disabled={saving}
                          id={`pos-tender-ref-${index}`}
                          maxLength={120}
                          onChange={(event) => {
                            setTenders((current) =>
                              current.map((entry, entryIndex) =>
                                entryIndex === index
                                  ? { ...entry, reference: event.target.value }
                                  : entry,
                              ),
                            );
                            setIdempotencyKey("");
                          }}
                          value={tender.reference}
                        />
                      </div>
                    ) : null}
                  </div>
                  {tenders.length > 1 ? (
                    <button
                      className="text-button"
                      disabled={saving}
                      onClick={() => {
                        setTenders((current) =>
                          current.filter((_, entryIndex) => entryIndex !== index),
                        );
                        setIdempotencyKey("");
                      }}
                      type="button"
                    >
                      {isBn ? "মুছুন" : "Remove"}
                    </button>
                  ) : null}
                </div>
              ))}
              {changeDue > BigInt(0) ? (
                <div className="pos-change">
                  <span>{isBn ? "ফেরত" : "Change"}</span>
                  <strong>{formatMinor(changeDue, currency, isBn ? "bn-BD" : "en-US")}</strong>
                </div>
              ) : null}
              {tenders.some((tender) => tender.method !== "CASH") ? (
                <p className="field-help">
                  {isBn
                    ? "ম্যানুয়াল ডিজিটাল পেমেন্ট ম্যানেজার যাচাই না করা পর্যন্ত পেন্ডিং থাকবে।"
                    : "Manual digital payments stay pending until a manager verifies them."}
                </p>
              ) : null}
            </div>

            {notice ? <InlineNotice>{notice}</InlineNotice> : null}
            <Button
              busy={saving}
              disabled={cart.length === 0 || !locationId}
              icon="check"
              type="submit"
            >
              {saving
                ? isBn
                  ? "প্রসেস হচ্ছে..."
                  : "Processing..."
                : isBn
                  ? `বিক্রয় সম্পন্ন · ${formatMinor(totals.total, currency, "bn-BD")}`
                  : `Complete sale · ${formatMinor(totals.total, currency, "en-US")}`}
            </Button>
          </form>
        </aside>
      </div>

      <Modal
        onClose={() => setPendingOpen(false)}
        open={pendingOpen}
        size="lg"
        subtitle={
          isBn
            ? "ম্যানুয়াল পেমেন্ট নিশ্চিত বা বাতিল করুন"
            : "Confirm or reject manual tender payments"
        }
        title={isBn ? "পেন্ডিং পেমেন্ট যাচাই" : "Pending payment verification"}
      >
        <TenderVerificationPanel
          onClose={() => setPendingOpen(false)}
          refreshKey={refreshKey}
          shopId={shopId}
        />
      </Modal>

      <Modal
        footer={
          receipt ? (
            <div className="modal-inline-actions">
              <Button
                icon="print"
                onClick={() => printReceipt(receipt, data?.shop.name ?? activeShop?.name ?? "Store")}
              >
                {isBn ? "রসিদ প্রিন্ট" : "Print receipt"}
              </Button>
              <Button onClick={() => setReceipt(null)} variant="secondary">
                {isBn ? "নতুন বিক্রয়" : "New sale"}
              </Button>
            </div>
          ) : undefined
        }
        onClose={() => setReceipt(null)}
        open={Boolean(receipt)}
        subtitle={receipt ? `${receipt.businessDate} · ${data?.shop.name ?? ""}` : undefined}
        title={receipt ? `${isBn ? "রসিদ" : "Receipt"} ${receipt.receiptNumber}` : ""}
      >
        {receipt ? (
          <div className="pos-receipt">
            <div className="pos-receipt-lines">
              {receipt.lines.map((line) => (
                <div key={line.id}>
                  <span>
                    {line.productName}
                    {line.variantLabel && line.variantLabel !== "Default"
                      ? ` (${line.variantLabel})`
                      : ""}{" "}
                    × {line.quantity}
                  </span>
                  <strong>{formatMinor(line.lineTotalMinor, receipt.currency)}</strong>
                </div>
              ))}
            </div>
            <div className="pos-receipt-totals">
              <div>
                <span>{isBn ? "সাবটোটাল" : "Subtotal"}</span>
                <strong>{formatMinor(receipt.subtotalMinor, receipt.currency)}</strong>
              </div>
              <div>
                <span>{isBn ? "ট্যাক্স" : "Tax"}</span>
                <strong>{formatMinor(receipt.taxMinor, receipt.currency)}</strong>
              </div>
              <div className="is-total">
                <span>{isBn ? "সর্বমোট" : "Total"}</span>
                <strong>{formatMinor(receipt.totalMinor, receipt.currency)}</strong>
              </div>
            </div>
            {receiptQr ? (
              <div className="pos-receipt-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="Receipt QR code" height={132} src={receiptQr} width={132} />
                <span>{receipt.receiptNumber}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </main>
  );
}
