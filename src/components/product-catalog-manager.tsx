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
  Skeleton,
  SkeletonCards,
  formatMinor,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf } from "@/lib/export";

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
  imageRef: string | null;
  category: { id: string; name: string } | null;
  trackingMode: "SIMPLE" | "LOT_EXPIRY";
  taxRateBps: number;
  taxInclusive: boolean;
  isActive: boolean;
  archivedAt: string | null;
  variants: ProductVariant[];
};

type ProductForm = {
  name: string;
  nameBn: string;
  description: string;
  imageRef: string;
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

const emptyForm: ProductForm = {
  name: "",
  nameBn: "",
  description: "",
  imageRef: "",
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

type VariantForm = {
  id: string | null;
  label: string;
  sku: string;
  barcode: string;
  unit: string;
  cost: string;
  sellingPrice: string;
  compareAtPrice: string;
  lowStockThreshold: string;
};

const emptyVariant: VariantForm = {
  id: null,
  label: "",
  sku: "",
  barcode: "",
  unit: "piece",
  cost: "0.00",
  sellingPrice: "",
  compareAtPrice: "",
  lowStockThreshold: "",
};

function toMinor(value: string) {
  const match = value.trim().match(/^(\d{1,13})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return (BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0") || "0")).toString();
}

function fromMinor(value: string | null | undefined) {
  if (!value || !/^\d+$/.test(value)) return "";
  const amount = BigInt(value);
  return `${amount / BigInt(100)}.${(amount % BigInt(100)).toString().padStart(2, "0")}`;
}

function productToForm(product: Product): ProductForm {
  const variant = product.variants.find((item) => item.isDefault) ?? product.variants[0];
  return {
    name: product.name,
    nameBn: product.nameBn ?? "",
    description: product.description ?? "",
    imageRef: product.imageRef ?? "",
    categoryId: product.category?.id ?? "",
    sku: variant?.sku ?? "",
    barcode: variant?.barcode ?? "",
    unit: variant?.unit ?? "piece",
    cost: fromMinor(variant?.costMinor),
    sellingPrice: fromMinor(variant?.sellingPriceMinor),
    compareAtPrice: fromMinor(variant?.compareAtPriceMinor),
    lowStockThreshold: variant?.lowStockThreshold ?? "",
    trackingMode: product.trackingMode,
    taxRate: String(product.taxRateBps / 100),
    taxInclusive: product.taxInclusive,
    isActive: product.isActive,
  };
}

export function ProductCatalogManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const currency = shops.find((shop) => shop.id === shopId)?.currency ?? "BDT";
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState<"list" | "form">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [variantForm, setVariantForm] = useState<VariantForm>(emptyVariant);
  const [variantSaving, setVariantSaving] = useState(false);
  const [variantError, setVariantError] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const [categoryRes, productRes] = await Promise.all([
        fetch(`/api/v1/shops/${shopId}/categories?limit=100`, {
          cache: "no-store",
          credentials: "same-origin",
        }),
        fetch(`/api/v1/shops/${shopId}/products?limit=100`, {
          cache: "no-store",
          credentials: "same-origin",
        }),
      ]);
      if (categoryRes.ok) {
        const result = (await categoryRes.json()) as { categories?: Category[] };
        setCategories(result.categories ?? []);
      }
      const result = (await productRes.json()) as {
        products?: Product[];
        canWrite?: boolean;
        error?: { message?: string };
      };
      if (!productRes.ok) {
        setError(result.error?.message ?? (isBn ? "পণ্য লোড করা যায়নি।" : "Could not load products."));
        return;
      }
      setProducts(result.products ?? []);
      setCanWrite(Boolean(result.canWrite));
    } catch {
      setError(isBn ? "পণ্য লোড করা যায়নি।" : "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = products.filter((product) => {
      if (categoryFilter && product.category?.id !== categoryFilter) return false;
      if (!needle) return true;
      return `${product.name} ${product.nameBn ?? ""} ${product.variants
        .map((variant) => `${variant.sku ?? ""} ${variant.barcode ?? ""}`)
        .join(" ")}`
        .toLowerCase()
        .includes(needle);
    });
    const sorted = [...list];
    if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "price") {
      sorted.sort(
        (a, b) =>
          Number(b.variants[0]?.sellingPriceMinor ?? 0) -
          Number(a.variants[0]?.sellingPriceMinor ?? 0),
      );
    }
    return sorted;
  }, [products, query, categoryFilter, sort]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, categoryId: categoryFilter || "" });
    setFormError("");
    setView("form");
  }

  function openEdit(product: Product) {
    setEditingId(product.id);
    setForm(productToForm(product));
    setFormError("");
    setView("form");
  }

  function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError(isBn ? "শুধু ছবি আপলোড করুন।" : "Please choose an image file.");
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setFormError(isBn ? "ছবি ২.৫ MB এর কম হতে হবে।" : "Image must be smaller than 2.5 MB.");
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setForm((current) => ({ ...current, imageRef: String(reader.result ?? "") }));
      setUploading(false);
    };
    reader.onerror = () => {
      setFormError(isBn ? "ছবি পড়া যায়নি।" : "Could not read the image.");
      setUploading(false);
    };
    reader.readAsDataURL(file);
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    const sellingPriceMinor = toMinor(form.sellingPrice);
    const costMinor = form.cost.trim() ? toMinor(form.cost) : "0";
    const compareAtPriceMinor = form.compareAtPrice.trim()
      ? toMinor(form.compareAtPrice)
      : null;
    if (form.name.trim().length < 1) {
      setFormError(isBn ? "পণ্যের নাম লিখুন।" : "Enter a product name.");
      return;
    }
    if (!sellingPriceMinor) {
      setFormError(isBn ? "বিক্রয়মূল্য সঠিকভাবে লিখুন।" : "Enter a valid selling price.");
      return;
    }
    if (costMinor === null) {
      setFormError(isBn ? "ক্রয়মূল্য সঠিকভাবে লিখুন।" : "Enter a valid cost price.");
      return;
    }
    const taxPercent = Number(form.taxRate);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      setFormError(isBn ? "ট্যাক্স ০–১০০% এর মধ্যে দিন।" : "Tax must be between 0 and 100%.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        name: form.name.trim(),
        nameBn: form.nameBn.trim() || null,
        description: form.description.trim() || null,
        imageRef: form.imageRef || null,
        categoryId: form.categoryId || null,
        trackingMode: form.trackingMode,
        taxRateBps: Math.round(taxPercent * 100),
        taxInclusive: form.taxInclusive,
        isActive: form.isActive,
        sku: form.sku.trim() || null,
        barcode: form.barcode.trim() || null,
        unit: form.unit.trim() || "piece",
        costMinor,
        sellingPriceMinor,
        compareAtPriceMinor,
        lowStockThreshold: form.lowStockThreshold.trim() || null,
      };
      const response = await fetch(
        editingId
          ? `/api/v1/shops/${shopId}/products/${editingId}`
          : `/api/v1/shops/${shopId}/products`,
        {
          method: editingId ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "পণ্য সংরক্ষণ করা যায়নি।" : "Could not save product."),
        );
        return;
      }
      setNotice(isBn ? "পণ্য সংরক্ষণ হয়েছে।" : "Product saved.");
      setView("list");
      await load();
    } catch {
      setFormError(isBn ? "পণ্য সংরক্ষণ করা যায়নি।" : "Could not save product.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveProduct(product: Product) {
    if (!shopId) return;
    if (
      !window.confirm(
        isBn ? `"${product.name}" আর্কাইভ করবেন?` : `Archive "${product.name}"?`,
      )
    ) {
      return;
    }
    setDeletingId(product.id);
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/products/${product.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: true }),
      });
      if (!response.ok) {
        setError(isBn ? "আর্কাইভ করা যায়নি।" : "Could not archive product.");
        return;
      }
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setNotice(isBn ? "পণ্য আর্কাইভ হয়েছে।" : "Product archived.");
    } finally {
      setDeletingId("");
    }
  }

  function openVariants(product: Product) {
    setVariantProduct(product);
    setVariantForm(emptyVariant);
    setVariantError("");
  }

  function startEditVariant(variant: ProductVariant) {
    setVariantForm({
      id: variant.id,
      label: variant.label,
      sku: variant.sku ?? "",
      barcode: variant.barcode ?? "",
      unit: variant.unit,
      cost: fromMinor(variant.costMinor),
      sellingPrice: fromMinor(variant.sellingPriceMinor),
      compareAtPrice: fromMinor(variant.compareAtPriceMinor),
      lowStockThreshold: variant.lowStockThreshold ?? "",
    });
  }

  async function saveVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId || !variantProduct) return;
    const sellingPriceMinor = toMinor(variantForm.sellingPrice);
    const costMinor = toMinor(variantForm.cost || "0");
    if (!sellingPriceMinor || !costMinor) {
      setVariantError(isBn ? "দাম সঠিকভাবে লিখুন।" : "Enter valid prices.");
      return;
    }
    setVariantSaving(true);
    setVariantError("");
    try {
      const payload = {
        label: variantForm.label.trim(),
        sku: variantForm.sku.trim() || null,
        barcode: variantForm.barcode.trim() || null,
        unit: variantForm.unit.trim() || "piece",
        costMinor,
        sellingPriceMinor,
        compareAtPriceMinor: variantForm.compareAtPrice.trim()
          ? toMinor(variantForm.compareAtPrice)
          : null,
        lowStockThreshold: variantForm.lowStockThreshold.trim() || null,
      };
      const response = await fetch(
        variantForm.id
          ? `/api/v1/shops/${shopId}/products/${variantProduct.id}/variants/${variantForm.id}`
          : `/api/v1/shops/${shopId}/products/${variantProduct.id}/variants`,
        {
          method: variantForm.id ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setVariantError(result.error?.message ?? (isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save variant."));
        return;
      }
      setVariantForm(emptyVariant);
      await load();
      const refreshed = await fetch(`/api/v1/shops/${shopId}/products?limit=100`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (refreshed.ok) {
        const data = (await refreshed.json()) as { products?: Product[] };
        const updated = data.products?.find((item) => item.id === variantProduct.id) ?? null;
        setVariantProduct(updated);
      }
    } catch {
      setVariantError(isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save variant.");
    } finally {
      setVariantSaving(false);
    }
  }

  async function removeVariant(variant: ProductVariant) {
    if (!shopId || !variantProduct || variant.isDefault) return;
    if (!window.confirm(isBn ? `${variant.label} মুছে ফেলবেন?` : `Delete variant "${variant.label}"?`)) {
      return;
    }
    const response = await fetch(
      `/api/v1/shops/${shopId}/products/${variantProduct.id}/variants/${variant.id}`,
      { method: "DELETE", credentials: "same-origin" },
    );
    if (!response.ok) {
      setVariantError(isBn ? "মুছে ফেলা যায়নি।" : "Could not delete variant.");
      return;
    }
    setVariantProduct((current) =>
      current ? { ...current, variants: current.variants.filter((item) => item.id !== variant.id) } : current,
    );
    setVariantForm(emptyVariant);
  }

  const exportColumns = [
    { header: "Name", value: (row: Product) => row.name },
    { header: "Category", value: (row: Product) => row.category?.name ?? "" },
    { header: "SKU", value: (row: Product) => row.variants[0]?.sku ?? "" },
    { header: "Price", value: (row: Product) => fromMinor(row.variants[0]?.sellingPriceMinor) },
    { header: "Cost", value: (row: Product) => fromMinor(row.variants[0]?.costMinor) },
    { header: "Tax %", value: (row: Product) => (row.taxRateBps / 100).toFixed(2) },
    { header: "Status", value: (row: Product) => (row.isActive ? "ACTIVE" : "INACTIVE") },
  ];

  if (view === "form") {
    return (
      <section className="page-stack">
        <PageHeader
          eyebrow={isBn ? "ক্যাটালগ" : "Catalog"}
          title={
            editingId
              ? isBn
                ? "পণ্য সম্পাদনা"
                : "Edit product"
              : isBn
                ? "নতুন পণ্য"
                : "New product"
          }
          subtitle={
            isBn
              ? "ছবি, দাম, স্টক ও ট্যাক্স তথ্য দিয়ে পণ্য সংরক্ষণ করুন।"
              : "Add images, pricing, stock tracking, and tax details."
          }
          actions={
            <Button
              icon="arrowLeft"
              onClick={() => {
                setView("list");
                setFormError("");
              }}
              variant="secondary"
            >
              {isBn ? "পণ্য তালিকায় ফিরুন" : "Back to products"}
            </Button>
          }
        />
        <form className="panel settings-form" onSubmit={submitProduct}>
          <div className="product-image-editor">
            <span className="product-image-preview">
              {form.imageRef ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt={form.name || "Product"} src={form.imageRef} />
              ) : (
                <Icon name="image" />
              )}
            </span>
            <div>
              <strong>{isBn ? "পণ্যের ছবি" : "Product image"}</strong>
              <p className="field-help">
                {isBn
                  ? "JPG/PNG/WEBP, সর্বোচ্চ ২.৫ MB। ছবি না থাকলে সুন্দর প্লেসহোল্ডার দেখাবে।"
                  : "JPG, PNG, or WEBP up to 2.5 MB. A clean placeholder appears when empty."}
              </p>
              <div className="row-actions">
                <Button
                  busy={uploading}
                  icon="upload"
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                  variant="secondary"
                >
                  {isBn ? "ছবি আপলোড" : "Upload image"}
                </Button>
                {form.imageRef ? (
                  <Button
                    icon="trash"
                    onClick={() => setForm({ ...form, imageRef: "" })}
                    type="button"
                    variant="ghost"
                  >
                    {isBn ? "সরান" : "Remove"}
                  </Button>
                ) : null}
              </div>
              <input
                accept="image/*"
                hidden
                onChange={handleImage}
                ref={fileInputRef}
                type="file"
              />
            </div>
          </div>

          <div className="field-grid">
            <div className="field">
              <label htmlFor="product-name">{isBn ? "পণ্যের নাম" : "Product name"}</label>
              <input
                id="product-name"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
                value={form.name}
              />
            </div>
            <div className="field">
              <label htmlFor="product-name-bn">
                {isBn ? "বাংলা নাম (ঐচ্ছিক)" : "Bangla name (optional)"}
              </label>
              <input
                id="product-name-bn"
                onChange={(event) => setForm({ ...form, nameBn: event.target.value })}
                value={form.nameBn}
              />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="product-description">
                {isBn ? "বিবরণ (ঐচ্ছিক)" : "Description (optional)"}
              </label>
              <textarea
                id="product-description"
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                rows={3}
                value={form.description}
              />
            </div>
            <SearchableSelect
              label={isBn ? "ক্যাটাগরি" : "Category"}
              onChange={(value) => setForm({ ...form, categoryId: value })}
              options={[
                { value: "", label: isBn ? "কোনো ক্যাটাগরি নেই" : "No category" },
                ...categories
                  .filter((category) => !category.archivedAt)
                  .map((category) => ({
                    value: category.id,
                    label: category.name,
                    meta: category.nameBn ?? undefined,
                  })),
              ]}
              value={form.categoryId}
            />
            <div className="field">
              <label htmlFor="product-sku">SKU</label>
              <input
                id="product-sku"
                onChange={(event) => setForm({ ...form, sku: event.target.value })}
                value={form.sku}
              />
            </div>
            <div className="field">
              <label htmlFor="product-barcode">{isBn ? "বারকোড" : "Barcode"}</label>
              <input
                id="product-barcode"
                onChange={(event) => setForm({ ...form, barcode: event.target.value })}
                value={form.barcode}
              />
            </div>
            <div className="field">
              <label htmlFor="product-unit">{isBn ? "ইউনিট" : "Unit"}</label>
              <input
                id="product-unit"
                onChange={(event) => setForm({ ...form, unit: event.target.value })}
                placeholder="piece / kg / litre"
                value={form.unit}
              />
            </div>
            <div className="field">
              <label htmlFor="product-selling-price">
                {isBn ? `বিক্রয়মূল্য (${currency})` : `Selling price (${currency})`}
              </label>
              <input
                id="product-selling-price"
                inputMode="decimal"
                onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
                placeholder="0.00"
                required
                value={form.sellingPrice}
              />
            </div>
            <div className="field">
              <label htmlFor="product-cost-price">
                {isBn ? `ক্রয়মূল্য (${currency})` : `Cost price (${currency})`}
              </label>
              <input
                id="product-cost-price"
                inputMode="decimal"
                onChange={(event) => setForm({ ...form, cost: event.target.value })}
                placeholder="0.00"
                value={form.cost}
              />
            </div>
            <div className="field">
              <label htmlFor="product-compare-price">
                {isBn ? "তুলনামূলক মূল্য (ঐচ্ছিক)" : "Compare-at price (optional)"}
              </label>
              <input
                id="product-compare-price"
                inputMode="decimal"
                onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })}
                placeholder="0.00"
                value={form.compareAtPrice}
              />
            </div>
            <div className="field">
              <label htmlFor="product-low-stock">
                {isBn ? "কম স্টক সীমা" : "Low-stock threshold"}
              </label>
              <input
                id="product-low-stock"
                inputMode="decimal"
                onChange={(event) =>
                  setForm({ ...form, lowStockThreshold: event.target.value })
                }
                placeholder="5"
                value={form.lowStockThreshold}
              />
            </div>
            <div className="field">
              <label htmlFor="product-tax">{isBn ? "ট্যাক্স হার (%)" : "Tax rate (%)"}</label>
              <input
                id="product-tax"
                inputMode="decimal"
                onChange={(event) => setForm({ ...form, taxRate: event.target.value })}
                value={form.taxRate}
              />
            </div>
            <div className="field">
              <label htmlFor="product-tracking">
                {isBn ? "স্টক ট্র্যাকিং" : "Stock tracking"}
              </label>
              <select
                id="product-tracking"
                onChange={(event) =>
                  setForm({
                    ...form,
                    trackingMode: event.target.value as ProductForm["trackingMode"],
                  })
                }
                value={form.trackingMode}
              >
                <option value="SIMPLE">{isBn ? "সাধারণ" : "Simple"}</option>
                <option value="LOT_EXPIRY">
                  {isBn ? "লট ও মেয়াদ" : "Lot & expiry"}
                </option>
              </select>
            </div>
          </div>

          <div className="toggle-grid">
            <label className="toggle-row">
              <input
                checked={form.taxInclusive}
                onChange={(event) =>
                  setForm({ ...form, taxInclusive: event.target.checked })
                }
                type="checkbox"
              />
              <span>{isBn ? "দামে ট্যাক্স অন্তর্ভুক্ত" : "Tax included in price"}</span>
            </label>
            <label className="toggle-row">
              <input
                checked={form.isActive}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                type="checkbox"
              />
              <span>{isBn ? "সক্রিয় পণ্য" : "Active product"}</span>
            </label>
          </div>

          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
          <div className="catalog-form-actions">
            <Button
              onClick={() => {
                setView("list");
                setFormError("");
              }}
              type="button"
              variant="secondary"
            >
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button busy={saving} icon="save" type="submit">
              {editingId
                ? isBn
                  ? "পরিবর্তন সংরক্ষণ"
                  : "Save changes"
                : isBn
                  ? "পণ্য তৈরি"
                  : "Create product"}
            </Button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "ক্যাটালগ" : "Catalog"}
        title={isBn ? "পণ্য" : "Products"}
        subtitle={
          isBn
            ? "পণ্যের ছবি, দাম, ভ্যারিয়েন্ট ও স্টক ট্র্যাকিং পরিচালনা করুন।"
            : "Manage product images, pricing, variants, and stock tracking."
        }
        actions={
          <>
            <Button
              icon="download"
              onClick={() => void exportExcelSmart("products", exportColumns, filtered, "Products")}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "products",
                  title: isBn ? "পণ্য তালিকা" : "Products",
                  columns: exportColumns,
                  rows: filtered,
                })
              }
              variant="secondary"
            >
              PDF
            </Button>
            <Link className="secondary-button" href="/categories">
              <Icon className="button-icon" name="categories" />
              <span>{isBn ? "ক্যাটাগরি" : "Categories"}</span>
            </Link>
            {canWrite ? (
              <Button icon="plus" onClick={openCreate}>
                {isBn ? "নতুন পণ্য" : "New product"}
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
        <div className="panel">
          <div className="table-toolbar">
            <div className="toolbar-search">
              <Icon name="search" />
              <input
                aria-label={isBn ? "পণ্য খুঁজুন" : "Search products"}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isBn ? "নাম, SKU বা বারকোড..." : "Name, SKU, or barcode..."}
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
                onChange={setCategoryFilter}
                options={[
                  { value: "", label: isBn ? "সব ক্যাটাগরি" : "All categories" },
                  ...categories
                    .filter((category) => !category.archivedAt)
                    .map((category) => ({ value: category.id, label: category.name })),
                ]}
                value={categoryFilter}
              />
              <SearchableSelect
                onChange={setSort}
                options={[
                  { value: "newest", label: isBn ? "নতুন আগে" : "Newest first" },
                  { value: "name", label: isBn ? "নাম অনুসারে" : "Name A–Z" },
                  { value: "price", label: isBn ? "দাম অনুসারে" : "Price high–low" },
                ]}
                value={sort}
              />
            </div>
          </div>
          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
          {notice ? <InlineNotice>{notice}</InlineNotice> : null}

          {loading ? (
            <>
              <SkeletonCards count={4} />
              <div className="catalog-product-grid">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div className="product-card" key={index}>
                    <Skeleton height={150} radius={12} />
                    <Skeleton height={14} width="70%" />
                    <Skeleton height={12} width="45%" />
                  </div>
                ))}
              </div>
            </>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="products"
              title={isBn ? "কোনো পণ্য নেই" : "No products found"}
              description={
                isBn
                  ? "ছবি ও দামসহ প্রথম পণ্য যোগ করুন।"
                  : "Add your first product with image and pricing."
              }
              action={
                canWrite ? (
                  <Button icon="plus" onClick={openCreate}>
                    {isBn ? "নতুন পণ্য" : "New product"}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="catalog-product-grid">
              {filtered.map((product) => {
                const variant =
                  product.variants.find((item) => item.isDefault) ?? product.variants[0];
                return (
                  <article className="product-card" key={product.id}>
                    <div className="product-thumb">
                      {product.imageRef ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img alt={product.name} src={product.imageRef} />
                      ) : (
                        <span className="product-thumb-placeholder" aria-hidden="true">
                          <Icon name="image" />
                        </span>
                      )}
                      <div className="product-card-badges">
                        <Badge tone={product.isActive ? "success" : "neutral"}>
                          {product.isActive
                            ? isBn
                              ? "সক্রিয়"
                              : "Active"
                            : isBn
                              ? "নিষ্ক্রিয়"
                              : "Inactive"}
                        </Badge>
                        {!product.isActive ? null : product.trackingMode === "LOT_EXPIRY" ? (
                          <Badge tone="info">{isBn ? "লট" : "Lot"}</Badge>
                        ) : null}
                      </div>
                    </div>
                    <div className="product-card-body">
                      <div>
                        <h3>{product.name}</h3>
                        {product.nameBn ? <p>{product.nameBn}</p> : null}
                      </div>
                      <div className="product-card-price">
                        <strong>
                          {formatMinor(
                            variant?.sellingPriceMinor ?? "0",
                            currency,
                            isBn ? "bn-BD" : "en-US",
                          )}
                        </strong>
                        {product.category ? (
                          <small>{product.category.name}</small>
                        ) : (
                          <small>{isBn ? "ক্যাটাগরি নেই" : "Uncategorised"}</small>
                        )}
                      </div>
                      <div className="product-card-meta">
                        <span>{product.variants.length} {isBn ? "ভ্যারিয়েন্ট" : "variants"}</span>
                        <span>{variant?.sku || "—"}</span>
                      </div>
                    </div>
                    {canWrite ? (
                      <div className="product-card-foot">
                        <Button
                          icon="edit"
                          onClick={() => openEdit(product)}
                          variant="secondary"
                        >
                          {isBn ? "সম্পাদনা" : "Edit"}
                        </Button>
                        <Button
                          icon="grid"
                          onClick={() => openVariants(product)}
                          variant="ghost"
                        >
                          {isBn ? "ভ্যারিয়েন্ট" : "Variants"}
                        </Button>
                        <Button
                          busy={deletingId === product.id}
                          icon="trash"
                          onClick={() => void archiveProduct(product)}
                          variant="ghost"
                        >
                          {isBn ? "আর্কাইভ" : "Archive"}
                        </Button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Modal
        onClose={() => setVariantProduct(null)}
        open={Boolean(variantProduct)}
        size="lg"
        subtitle={variantProduct?.name}
        title={isBn ? "ভ্যারিয়েন্ট ও দাম" : "Variants & pricing"}
      >
        {variantProduct ? (
          <div className="variant-manager">
            <ul className="variant-list">
              {variantProduct.variants.map((variant) => (
                <li key={variant.id}>
                  <div>
                    <strong>{variant.label}</strong>
                    <small>
                      {formatMinor(variant.sellingPriceMinor, currency, isBn ? "bn-BD" : "en-US")}
                      {variant.sku ? ` · ${variant.sku}` : ""}
                    </small>
                  </div>
                  {canWrite ? (
                    <div className="row-actions">
                      <Button
                        icon="edit"
                        onClick={() => startEditVariant(variant)}
                        variant="ghost"
                      >
                        {isBn ? "সম্পাদনা" : "Edit"}
                      </Button>
                      {!variant.isDefault ? (
                        <Button
                          icon="trash"
                          onClick={() => void removeVariant(variant)}
                          variant="ghost"
                        >
                          {isBn ? "মুছুন" : "Delete"}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {canWrite ? (
              <form className="auth-form" onSubmit={saveVariant}>
                <h3>
                  {variantForm.id
                    ? isBn
                      ? "ভ্যারিয়েন্ট সম্পাদনা"
                      : "Edit variant"
                    : isBn
                      ? "নতুন ভ্যারিয়েন্ট"
                      : "Add variant"}
                </h3>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="variant-label">{isBn ? "লেবেল" : "Label"}</label>
                    <input
                      id="variant-label"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, label: event.target.value })
                      }
                      placeholder="Large / Red / 500g"
                      required
                      value={variantForm.label}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="variant-unit">{isBn ? "ইউনিট" : "Unit"}</label>
                    <input
                      id="variant-unit"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, unit: event.target.value })
                      }
                      value={variantForm.unit}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="variant-selling">
                      {isBn ? "বিক্রয়মূল্য" : "Selling price"}
                    </label>
                    <input
                      id="variant-selling"
                      inputMode="decimal"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, sellingPrice: event.target.value })
                      }
                      required
                      value={variantForm.sellingPrice}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="variant-cost">{isBn ? "ক্রয়মূল্য" : "Cost price"}</label>
                    <input
                      id="variant-cost"
                      inputMode="decimal"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, cost: event.target.value })
                      }
                      value={variantForm.cost}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="variant-sku">SKU</label>
                    <input
                      id="variant-sku"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, sku: event.target.value })
                      }
                      value={variantForm.sku}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="variant-barcode">Barcode</label>
                    <input
                      id="variant-barcode"
                      onChange={(event) =>
                        setVariantForm({ ...variantForm, barcode: event.target.value })
                      }
                      value={variantForm.barcode}
                    />
                  </div>
                </div>
                {variantError ? <InlineNotice kind="error">{variantError}</InlineNotice> : null}
                <div className="catalog-form-actions">
                  {variantForm.id ? (
                    <Button
                      onClick={() => setVariantForm(emptyVariant)}
                      type="button"
                      variant="secondary"
                    >
                      {isBn ? "নতুন ভ্যারিয়েন্ট" : "New variant"}
                    </Button>
                  ) : null}
                  <Button busy={variantSaving} icon="save" type="submit">
                    {isBn ? "সংরক্ষণ" : "Save variant"}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
