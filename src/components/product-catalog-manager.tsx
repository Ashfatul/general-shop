"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string; currency: string };
type Category = {
  id: string;
  name: string;
  nameBn: string | null;
  archivedAt: string | null;
  _count: { products: number; children: number };
};
type ProductVariant = {
  id: string;
  label: string;
  sku: string | null;
  barcode: string | null;
  unit: string;
  costMinor: string;
  sellingPriceMinor: string;
  compareAtPriceMinor: string | null;
  lowStockThreshold: string | null;
  isActive: boolean;
  isDefault: boolean;
};
type Product = {
  id: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  category: { id: string; name: string } | null;
  trackingMode: "SIMPLE" | "LOT_EXPIRY";
  taxRateBps: number;
  taxInclusive: boolean;
  isActive: boolean;
  archivedAt: string | null;
  variants: ProductVariant[];
};
type ApiResult = {
  categories?: Category[];
  products?: Product[];
  nextCursor?: string | null;
  canWrite?: boolean;
  category?: Category;
  product?: Product;
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: { field: string; message: string }[];
  };
};
type ProductForm = {
  name: string;
  nameBn: string;
  description: string;
  categoryId: string;
  sku: string;
  barcode: string;
  unit: string;
  cost: string;
  sellingPrice: string;
  compareAtPrice: string;
  lowStockThreshold: string;
  trackingMode: "SIMPLE" | "LOT_EXPIRY";
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
};
type VariantForm = {
  label: string;
  sku: string;
  barcode: string;
  unit: string;
  cost: string;
  sellingPrice: string;
  compareAtPrice: string;
  lowStockThreshold: string;
};

const emptyForm: ProductForm = {
  name: "",
  nameBn: "",
  description: "",
  categoryId: "",
  sku: "",
  barcode: "",
  unit: "piece",
  cost: "0.00",
  sellingPrice: "",
  compareAtPrice: "",
  lowStockThreshold: "",
  trackingMode: "SIMPLE",
  taxRate: "0",
  taxInclusive: false,
  isActive: true,
};
const emptyVariantForm: VariantForm = {
  label: "",
  sku: "",
  barcode: "",
  unit: "piece",
  cost: "0.00",
  sellingPrice: "",
  compareAtPrice: "",
  lowStockThreshold: "",
};

function toMinorUnits(value: string) {
  const match = value.trim().match(/^(\d{1,13})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return (BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0") || "0")).toString();
}

function fromMinorUnits(value: string | null | undefined) {
  if (!value || !/^\d+$/.test(value)) return "";
  const amount = BigInt(value);
  return `${amount / BigInt(100)}.${(amount % BigInt(100)).toString().padStart(2, "0")}`;
}

function toBasisPoints(value: string) {
  const match = value.trim().match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const whole = Number(match[1]);
  if (whole > 100 || (whole === 100 && Number(match[2] ?? "0") > 0)) return null;
  return whole * 100 + Number((match[2] ?? "").padEnd(2, "0") || "0");
}

function formatMoney(minor: string, currency: string, locale: string) {
  if (!/^\d+$/.test(minor)) return "—";
  const amount = BigInt(minor);
  const whole = amount / BigInt(100);
  const fraction = (amount % BigInt(100)).toString().padStart(2, "0");
  const formattedWhole = new Intl.NumberFormat(locale).format(Number(whole));
  return `${currency} ${formattedWhole}.${fraction}`;
}

function formFromProduct(product: Product): ProductForm {
  const variant = product.variants.find(({ isDefault }) => isDefault);
  return {
    name: product.name,
    nameBn: product.nameBn ?? "",
    description: product.description ?? "",
    categoryId: product.category?.id ?? "",
    sku: variant?.sku ?? "",
    barcode: variant?.barcode ?? "",
    unit: variant?.unit ?? "piece",
    cost: fromMinorUnits(variant?.costMinor),
    sellingPrice: fromMinorUnits(variant?.sellingPriceMinor),
    compareAtPrice: fromMinorUnits(variant?.compareAtPriceMinor),
    lowStockThreshold: variant?.lowStockThreshold ?? "",
    trackingMode: product.trackingMode,
    taxRate: (product.taxRateBps / 100).toString(),
    taxInclusive: product.taxInclusive,
    isActive: product.isActive,
  };
}

export function ProductCatalogManager({ shops }: { shops: ShopOption[] }) {
  const { locale, t } = useLocale();
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [categoryName, setCategoryName] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [variantTargetId, setVariantTargetId] = useState<string | null>(null);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantForm, setVariantForm] = useState<VariantForm>(emptyVariantForm);

  useEffect(() => {
    if (!shopId) return;

    const controller = new AbortController();
    async function loadCatalog() {
      setLoading(true);
      setLoadError("");
      const query = new URLSearchParams({ limit: "50" });
      if (search) query.set("search", search);
      if (categoryFilter) query.set("categoryId", categoryFilter);
      if (includeArchived) query.set("includeArchived", "true");

      try {
        const [categoryResponse, productResponse] = await Promise.all([
          fetch(`/api/v1/shops/${shopId}/categories?limit=100`, {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch(`/api/v1/shops/${shopId}/products?${query.toString()}`, {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        const [categoryResult, productResult] = (await Promise.all([
          categoryResponse.json(),
          productResponse.json(),
        ])) as [ApiResult, ApiResult];

        if (!categoryResponse.ok || !productResponse.ok) {
          setLoadError(
            categoryResult.error?.message ??
              productResult.error?.message ??
              t("catalogLoadFailed"),
          );
          setCategories([]);
          setProducts([]);
          return;
        }

        setCategories(categoryResult.categories ?? []);
        setProducts(productResult.products ?? []);
        setNextCursor(productResult.nextCursor ?? null);
        setCanWrite(productResult.canWrite === true);
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(t("catalogLoadFailed"));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadCatalog();
    return () => controller.abort();
  }, [shopId, search, categoryFilter, includeArchived, refreshKey, t]);

  function resetForm() {
    setForm(emptyForm);
    setEditingProduct(null);
    setFieldErrors({});
    setError("");
    setNotice("");
  }

  async function loadMore() {
    if (!shopId || !nextCursor || loading) return;
    setLoading(true);
    setError("");
    const query = new URLSearchParams({ limit: "50", cursor: nextCursor });
    if (search) query.set("search", search);
    if (categoryFilter) query.set("categoryId", categoryFilter);
    if (includeArchived) query.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/v1/shops/${shopId}/products?${query.toString()}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        setError(result.error?.message ?? t("catalogLoadFailed"));
        return;
      }
      setProducts((current) => [...current, ...(result.products ?? [])]);
      setNextCursor(result.nextCursor ?? null);
    } catch {
      setError(t("catalogLoadFailed"));
    } finally {
      setLoading(false);
    }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/categories`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: categoryName }),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok || !result.category) {
        setError(result.error?.message ?? t("catalogRequestFailed"));
        return;
      }
      setCategoryName("");
      setNotice(t("catalogCategoryCreated"));
      setRefreshKey((key) => key + 1);
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    setFieldErrors({});

    const sellingPriceMinor = toMinorUnits(form.sellingPrice);
    const costMinor = toMinorUnits(form.cost || "0");
    const compareAtPriceMinor = form.compareAtPrice
      ? toMinorUnits(form.compareAtPrice)
      : null;
    const taxRateBps = toBasisPoints(form.taxRate || "0");
    const validationErrors: Record<string, string> = {};
    if (!sellingPriceMinor) validationErrors.sellingPrice = t("catalogRequestFailed");
    if (!costMinor) validationErrors.cost = t("catalogRequestFailed");
    if (form.compareAtPrice && !compareAtPriceMinor) {
      validationErrors.compareAtPrice = t("catalogRequestFailed");
    }
    if (taxRateBps === null) validationErrors.taxRate = t("catalogRequestFailed");
    if (
      sellingPriceMinor &&
      compareAtPriceMinor &&
      BigInt(compareAtPriceMinor) <= BigInt(sellingPriceMinor)
    ) {
      validationErrors.compareAtPrice = t("catalogRequestFailed");
    }
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setSaving(false);
      return;
    }

    const payload = {
      name: form.name,
      nameBn: form.nameBn || null,
      description: form.description || null,
      categoryId: form.categoryId || null,
      sku: form.sku || null,
      barcode: form.barcode || null,
      unit: form.unit,
      costMinor,
      sellingPriceMinor,
      compareAtPriceMinor,
      lowStockThreshold: form.lowStockThreshold || null,
      trackingMode: form.trackingMode,
      taxRateBps,
      taxInclusive: form.taxInclusive,
      isActive: form.isActive,
    };

    try {
      const wasEditing = editingProduct !== null;
      const response = await fetch(
        editingProduct
          ? `/api/v1/shops/${shopId}/products/${editingProduct}`
          : `/api/v1/shops/${shopId}/products`,
        {
          method: editingProduct ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        setError(result.error?.message ?? t("catalogRequestFailed"));
        setFieldErrors(
          Object.fromEntries(
            (result.error?.fieldErrors ?? []).map(({ field, message }) => [
              field,
              message,
            ]),
          ),
        );
        return;
      }
      resetForm();
      setNotice(wasEditing ? t("catalogUpdateSuccess") : t("catalogCreateSuccess"));
      setRefreshKey((key) => key + 1);
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function updateProduct(product: Product, patch: Record<string, unknown>) {
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/products/${product.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        setError(result.error?.message ?? t("catalogRequestFailed"));
        return;
      }
      setRefreshKey((key) => key + 1);
    } catch {
      setError(t("networkRequestFailed"));
    }
  }

  async function saveVariant(event: FormEvent<HTMLFormElement>, productId: string) {
    event.preventDefault();
    const costMinor = toMinorUnits(variantForm.cost || "0");
    const sellingPriceMinor = toMinorUnits(variantForm.sellingPrice);
    const compareAtPriceMinor = variantForm.compareAtPrice
      ? toMinorUnits(variantForm.compareAtPrice)
      : null;
    if (
      !costMinor ||
      !sellingPriceMinor ||
      (variantForm.compareAtPrice && !compareAtPriceMinor) ||
      (sellingPriceMinor &&
        compareAtPriceMinor &&
        BigInt(compareAtPriceMinor) <= BigInt(sellingPriceMinor))
    ) {
      setError(t("catalogRequestFailed"));
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const wasEditing = editingVariantId !== null;
      const response = await fetch(
        editingVariantId
          ? `/api/v1/shops/${shopId}/products/${productId}/variants/${editingVariantId}`
          : `/api/v1/shops/${shopId}/products/${productId}/variants`,
        {
          method: wasEditing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: variantForm.label,
            sku: variantForm.sku || null,
            barcode: variantForm.barcode || null,
            unit: variantForm.unit,
            costMinor,
            sellingPriceMinor,
            compareAtPriceMinor,
            lowStockThreshold: variantForm.lowStockThreshold || null,
          }),
        },
      );
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        setError(result.error?.message ?? t("catalogRequestFailed"));
        return;
      }
      setVariantTargetId(null);
      setEditingVariantId(null);
      setVariantForm(emptyVariantForm);
      setNotice(wasEditing ? t("catalogVariantUpdated") : t("catalogVariantCreated"));
      setRefreshKey((key) => key + 1);
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  function startEditingVariant(productId: string, variant: ProductVariant) {
    setVariantTargetId(productId);
    setEditingVariantId(variant.id);
    setVariantForm({
      label: variant.label,
      sku: variant.sku ?? "",
      barcode: variant.barcode ?? "",
      unit: variant.unit,
      cost: fromMinorUnits(variant.costMinor),
      sellingPrice: fromMinorUnits(variant.sellingPriceMinor),
      compareAtPrice: fromMinorUnits(variant.compareAtPriceMinor),
      lowStockThreshold: variant.lowStockThreshold ?? "",
    });
    setError("");
    setNotice("");
  }

  async function updateVariant(productId: string, variant: ProductVariant) {
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/products/${productId}/variants/${variant.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !variant.isActive }),
        },
      );
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        setError(result.error?.message ?? t("catalogRequestFailed"));
        return;
      }
      setRefreshKey((key) => key + 1);
    } catch {
      setError(t("networkRequestFailed"));
    }
  }

  function startEditing(product: Product) {
    setEditingProduct(product.id);
    setForm(formFromProduct(product));
    setFieldErrors({});
    setError("");
    setNotice("");
  }

  if (shops.length === 0) {
    return (
      <main className="module-page catalog-page">
        <p className="eyebrow">{t("products")}</p>
        <h1>{t("products")}</h1>
        <section className="module-empty-state">
          <h2>{t("catalogNoShops")}</h2>
        </section>
      </main>
    );
  }

  const selectedShop = shops.find(({ id }) => id === shopId) ?? shops[0];

  return (
    <main className="module-page catalog-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("overview")}</p>
          <h1>{t("products")}</h1>
          <p className="page-intro">{t("catalogIntro")}</p>
        </div>
        {shops.length > 1 && (
          <div className="store-field catalog-shop-select">
            <label htmlFor="catalog-shop">{t("roleShopLabel")}</label>
            <select
              id="catalog-shop"
              value={shopId}
              onChange={(event) => {
                setShopId(event.target.value);
                setProducts([]);
                setCategories([]);
                setNextCursor(null);
                setVariantTargetId(null);
                setEditingVariantId(null);
                resetForm();
              }}
            >
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="catalog-notice" role="status">{notice}</p>}
      {loadError && <p className="form-error" role="alert">{loadError}</p>}

      {canWrite ? (
        <div className="catalog-management-grid">
          <section className="store-setup-card catalog-card">
            <div className="store-form-intro">
              <h2>{t("catalogCategoryAdd")}</h2>
            </div>
            <form className="catalog-category-form" onSubmit={addCategory}>
              <div className="store-field">
                <label htmlFor="catalog-category-name">{t("catalogCategoryName")}</label>
                <input
                  id="catalog-category-name"
                  maxLength={100}
                  onChange={(event) => setCategoryName(event.target.value)}
                  required
                  value={categoryName}
                />
              </div>
              <button className="secondary-button" disabled={saving} type="submit">
                {t("catalogCategoryAdd")}
              </button>
            </form>
            {categories.length > 0 && (
              <ul className="catalog-category-list">
                {categories.map((category) => (
                  <li key={category.id}>
                    <span>{category.name}</span>
                    <span className="catalog-muted">{category._count.products}</span>
                    {!category.archivedAt && (
                      <button
                        className="text-button"
                        disabled={saving}
                        onClick={() => {
                          void fetch(`/api/v1/shops/${shopId}/categories/${category.id}`, {
                            method: "PATCH",
                            credentials: "same-origin",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ archived: true }),
                          }).then((response) => {
                            if (!response.ok) throw new Error(t("catalogRequestFailed"));
                            setRefreshKey((key) => key + 1);
                          }).catch(() => setError(t("catalogRequestFailed")));
                        }}
                        type="button"
                      >
                        {t("catalogCategoryArchive")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form className="store-setup-card catalog-card" onSubmit={submitProduct}>
            <div className="store-form-intro">
              <h2>{editingProduct ? t("catalogEditProduct") : t("catalogCreateProduct")}</h2>
            </div>
            <div className="catalog-form-grid">
              <div className="store-field">
                <label htmlFor="catalog-product-name">{t("catalogProductName")}</label>
                <input
                  id="catalog-product-name"
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                  value={form.name}
                />
                {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-product-name-bn">{t("catalogNameBn")}</label>
                <input
                  id="catalog-product-name-bn"
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, nameBn: event.target.value })}
                  value={form.nameBn}
                />
              </div>
              <div className="store-field">
                <label htmlFor="catalog-category">{t("catalogCategory")}</label>
                <select
                  id="catalog-category"
                  onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                  value={form.categoryId}
                >
                  <option value="">{t("catalogNoCategory")}</option>
                  {categories.filter(({ archivedAt }) => !archivedAt).map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                {fieldErrors.categoryId && <span className="field-error">{fieldErrors.categoryId}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-sku">{t("catalogSku")}</label>
                <input
                  id="catalog-sku"
                  maxLength={64}
                  onChange={(event) => setForm({ ...form, sku: event.target.value })}
                  value={form.sku}
                />
                {fieldErrors.sku && <span className="field-error">{fieldErrors.sku}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-barcode">{t("catalogBarcode")}</label>
                <input
                  id="catalog-barcode"
                  maxLength={64}
                  onChange={(event) => setForm({ ...form, barcode: event.target.value })}
                  value={form.barcode}
                />
                {fieldErrors.barcode && <span className="field-error">{fieldErrors.barcode}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-unit">{t("catalogUnit")}</label>
                <input
                  id="catalog-unit"
                  maxLength={20}
                  onChange={(event) => setForm({ ...form, unit: event.target.value })}
                  required
                  value={form.unit}
                />
                {fieldErrors.unit && <span className="field-error">{fieldErrors.unit}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-cost">{t("catalogCost")} ({selectedShop.currency})</label>
                <input
                  id="catalog-cost"
                  inputMode="decimal"
                  onChange={(event) => setForm({ ...form, cost: event.target.value })}
                  value={form.cost}
                />
                {fieldErrors.cost && <span className="field-error">{fieldErrors.cost}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-price">{t("catalogSellingPrice")} ({selectedShop.currency})</label>
                <input
                  id="catalog-price"
                  inputMode="decimal"
                  onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                  required
                  value={form.sellingPrice}
                />
                {fieldErrors.sellingPrice && <span className="field-error">{fieldErrors.sellingPrice}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-compare-price">{t("catalogCompareAt")} ({selectedShop.currency})</label>
                <input
                  id="catalog-compare-price"
                  inputMode="decimal"
                  onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })}
                  value={form.compareAtPrice}
                />
                {fieldErrors.compareAtPrice && <span className="field-error">{fieldErrors.compareAtPrice}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-threshold">{t("catalogLowStock")}</label>
                <input
                  id="catalog-threshold"
                  inputMode="decimal"
                  onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })}
                  value={form.lowStockThreshold}
                />
                {fieldErrors.lowStockThreshold && <span className="field-error">{fieldErrors.lowStockThreshold}</span>}
              </div>
              <div className="store-field">
                <label htmlFor="catalog-tracking">{t("catalogTrackingMode")}</label>
                <select
                  id="catalog-tracking"
                  onChange={(event) => {
                    const trackingMode = event.target.value;
                    if (trackingMode === "SIMPLE" || trackingMode === "LOT_EXPIRY") {
                      setForm({ ...form, trackingMode });
                    }
                  }}
                  value={form.trackingMode}
                >
                  <option value="SIMPLE">{t("catalogSimpleTracking")}</option>
                  <option value="LOT_EXPIRY">{t("catalogLotTracking")}</option>
                </select>
              </div>
              <div className="store-field">
                <label htmlFor="catalog-tax-rate">{t("catalogTaxRate")}</label>
                <input
                  id="catalog-tax-rate"
                  inputMode="decimal"
                  onChange={(event) => setForm({ ...form, taxRate: event.target.value })}
                  value={form.taxRate}
                />
                {fieldErrors.taxRate && <span className="field-error">{fieldErrors.taxRate}</span>}
              </div>
              <div className="store-field catalog-description-field">
                <label htmlFor="catalog-description">{t("catalogDescription")}</label>
                <textarea
                  id="catalog-description"
                  maxLength={2_000}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  rows={3}
                  value={form.description}
                />
              </div>
            </div>
            <div className="catalog-checkboxes">
              <label>
                <input
                  checked={form.taxInclusive}
                  onChange={(event) => setForm({ ...form, taxInclusive: event.target.checked })}
                  type="checkbox"
                />
                {t("catalogTaxInclusive")}
              </label>
              <label>
                <input
                  checked={form.isActive}
                  onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                  type="checkbox"
                />
                {t("catalogActive")}
              </label>
            </div>
            <div className="catalog-form-actions">
              {editingProduct && (
                <button className="secondary-button" onClick={resetForm} type="button">
                  {t("catalogCancelEdit")}
                </button>
              )}
              <button className="primary-button" disabled={saving} type="submit">
                {saving
                  ? t("creatingStore")
                  : editingProduct
                    ? t("catalogUpdateProduct")
                    : t("catalogSaveProduct")}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <p className="catalog-muted">{t("catalogNoWrite")}</p>
      )}

      <section className="store-setup-card catalog-card">
        <div className="catalog-list-heading">
          <div>
            <h2>{t("products")}</h2>
          </div>
          <form
            className="catalog-search-form"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(searchInput.trim());
            }}
          >
            <div className="store-field">
              <label className="visually-hidden" htmlFor="catalog-search">{t("catalogSearch")}</label>
              <input
                id="catalog-search"
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t("catalogSearch")}
                value={searchInput}
              />
            </div>
            <div className="store-field">
              <label className="visually-hidden" htmlFor="catalog-filter-category">{t("catalogCategory")}</label>
              <select
                id="catalog-filter-category"
                onChange={(event) => setCategoryFilter(event.target.value)}
                value={categoryFilter}
              >
                <option value="">{t("catalogAllCategories")}</option>
                {categories.filter(({ archivedAt }) => !archivedAt).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
            <label className="catalog-archived-toggle">
              <input
                checked={includeArchived}
                onChange={(event) => setIncludeArchived(event.target.checked)}
                type="checkbox"
              />
              {t("catalogIncludeArchived")}
            </label>
          </form>
        </div>

        {loading && <p aria-live="polite">{t("catalogLoading")}</p>}
        {!loading && products.length === 0 && !loadError && <p>{t("catalogEmpty")}</p>}
        {products.length > 0 && (
          <div className="catalog-product-list">
            {products.map((product) => {
              const variant = product.variants.find(({ isDefault }) => isDefault);
              const archived = product.archivedAt !== null;
              return (
                <article className="catalog-product-record" key={product.id}>
                  <div className="catalog-product-row">
                    <div className="catalog-product-main">
                      <h3>{product.name}</h3>
                      {product.nameBn && <p>{product.nameBn}</p>}
                      <p className="catalog-muted">
                        {[product.category?.name, variant?.sku, variant?.barcode]
                          .filter(Boolean)
                          .join(" · ") || t("catalogNoCategory")}
                      </p>
                    </div>
                    <div className="catalog-product-price">
                      <strong>{formatMoney(variant?.sellingPriceMinor ?? "0", selectedShop.currency, locale)}</strong>
                      <span>{variant?.unit ?? "piece"}</span>
                    </div>
                    <div className="catalog-product-status">
                      <span>{t("catalogStatusLabel")}: {archived
                        ? t("catalogArchivedStatus")
                        : product.isActive
                          ? t("catalogActiveStatus")
                          : t("catalogInactiveStatus")}</span>
                    </div>
                    {canWrite && (
                      <div className="catalog-product-actions">
                        <button className="text-button" onClick={() => startEditing(product)} type="button">
                          {t("catalogEditProduct")}
                        </button>
                        {!archived && (
                          <button
                            className="text-button"
                            onClick={() => {
                              setVariantTargetId((current) => current === product.id ? null : product.id);
                              setEditingVariantId(null);
                              setVariantForm(emptyVariantForm);
                            }}
                            type="button"
                          >
                            {t("catalogVariantAdd")}
                          </button>
                        )}
                        <button
                          className="text-button"
                          onClick={() => void updateProduct(product, archived ? { archived: false } : { archived: true })}
                          type="button"
                        >
                          {archived ? t("catalogRestoreAction") : t("catalogArchiveAction")}
                        </button>
                      </div>
                    )}
                  </div>
                  {product.variants.length > 1 && (
                    <ul className="catalog-variant-list">
                      {product.variants.filter(({ isDefault }) => !isDefault).map((productVariant) => (
                        <li key={productVariant.id}>
                          <span>{productVariant.label}</span>
                          <span>{productVariant.sku ?? productVariant.barcode ?? "—"}</span>
                          <strong>{formatMoney(productVariant.sellingPriceMinor, selectedShop.currency, locale)}</strong>
                          {canWrite && (
                            <span className="catalog-variant-actions-inline">
                              <button
                                className="text-button"
                                onClick={() => startEditingVariant(product.id, productVariant)}
                                type="button"
                              >
                                {t("catalogVariantEdit")}
                              </button>
                              <button
                                className="text-button"
                                onClick={() => void updateVariant(product.id, productVariant)}
                                type="button"
                              >
                                {productVariant.isActive ? t("catalogVariantDeactivate") : t("catalogVariantActivate")}
                              </button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {variantTargetId === product.id && (
                    <form className="catalog-variant-form" onSubmit={(event) => void saveVariant(event, product.id)}>
                      <div className="store-field">
                        <label htmlFor={`variant-label-${product.id}`}>{t("catalogVariantLabel")}</label>
                        <input
                          id={`variant-label-${product.id}`}
                          maxLength={80}
                          onChange={(event) => setVariantForm({ ...variantForm, label: event.target.value })}
                          required
                          value={variantForm.label}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-sku-${product.id}`}>{t("catalogSku")}</label>
                        <input
                          id={`variant-sku-${product.id}`}
                          maxLength={64}
                          onChange={(event) => setVariantForm({ ...variantForm, sku: event.target.value })}
                          value={variantForm.sku}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-barcode-${product.id}`}>{t("catalogBarcode")}</label>
                        <input
                          id={`variant-barcode-${product.id}`}
                          maxLength={64}
                          onChange={(event) => setVariantForm({ ...variantForm, barcode: event.target.value })}
                          value={variantForm.barcode}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-unit-${product.id}`}>{t("catalogUnit")}</label>
                        <input
                          id={`variant-unit-${product.id}`}
                          maxLength={20}
                          onChange={(event) => setVariantForm({ ...variantForm, unit: event.target.value })}
                          value={variantForm.unit}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-cost-${product.id}`}>{t("catalogCost")} ({selectedShop.currency})</label>
                        <input
                          id={`variant-cost-${product.id}`}
                          inputMode="decimal"
                          onChange={(event) => setVariantForm({ ...variantForm, cost: event.target.value })}
                          value={variantForm.cost}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-price-${product.id}`}>{t("catalogSellingPrice")} ({selectedShop.currency})</label>
                        <input
                          id={`variant-price-${product.id}`}
                          inputMode="decimal"
                          onChange={(event) => setVariantForm({ ...variantForm, sellingPrice: event.target.value })}
                          required
                          value={variantForm.sellingPrice}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-compare-price-${product.id}`}>{t("catalogCompareAt")} ({selectedShop.currency})</label>
                        <input
                          id={`variant-compare-price-${product.id}`}
                          inputMode="decimal"
                          onChange={(event) => setVariantForm({ ...variantForm, compareAtPrice: event.target.value })}
                          value={variantForm.compareAtPrice}
                        />
                      </div>
                      <div className="store-field">
                        <label htmlFor={`variant-threshold-${product.id}`}>{t("catalogLowStock")}</label>
                        <input
                          id={`variant-threshold-${product.id}`}
                          inputMode="decimal"
                          onChange={(event) => setVariantForm({ ...variantForm, lowStockThreshold: event.target.value })}
                          value={variantForm.lowStockThreshold}
                        />
                      </div>
                      <div className="catalog-form-actions catalog-variant-actions">
                        <button
                          className="secondary-button"
                          onClick={() => {
                            setVariantTargetId(null);
                            setEditingVariantId(null);
                          }}
                          type="button"
                        >
                          {t("catalogCancelEdit")}
                        </button>
                        <button className="primary-button" disabled={saving} type="submit">
                          {editingVariantId ? t("catalogVariantEdit") : t("catalogVariantAdd")}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
        {nextCursor && (
          <button className="secondary-button catalog-load-more" disabled={loading} onClick={() => void loadMore()} type="button">
            {t("catalogLoadMore")}
          </button>
        )}
      </section>
    </main>
  );
}
