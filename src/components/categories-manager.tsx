"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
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
  Spinner,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf } from "@/lib/export";

type ShopOption = { id: string; name: string };
type Category = {
  id: string;
  name: string;
  nameBn: string | null;
  parentId: string | null;
  sortOrder: number;
  archivedAt: string | null;
  _count: { products: number; children: number };
};

type FormState = {
  id: string | null;
  name: string;
  nameBn: string;
  parentId: string;
  sortOrder: string;
};

const emptyForm: FormState = { id: null, name: "", nameBn: "", parentId: "", sortOrder: "0" };

export function CategoriesManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [categories, setCategories] = useState<Category[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/categories?limit=100${showArchived ? "&includeArchived=true" : ""}`,
        { cache: "no-store", credentials: "same-origin" },
      );
      const result = (await response.json()) as {
        categories?: Category[];
        canWrite?: boolean;
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "ক্যাটাগরি লোড করা যায়নি।" : "Could not load categories."));
        return;
      }
      setCategories(result.categories ?? []);
      setCanWrite(Boolean(result.canWrite));
    } catch {
      setError(isBn ? "ক্যাটাগরি লোড করা যায়নি।" : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }, [shopId, showArchived, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const parentOptions = useMemo(() => {
    return [
      { value: "", label: isBn ? "কোনো প্যারেন্ট নেই" : "No parent" },
      ...categories
        .filter((category) => !category.archivedAt && category.id !== form.id)
        .map((category) => ({
          value: category.id,
          label: category.name,
          meta: category.nameBn ?? undefined,
        })),
    ];
  }, [categories, form.id, isBn]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return categories;
    return categories.filter((category) =>
      `${category.name} ${category.nameBn ?? ""}`.toLowerCase().includes(needle),
    );
  }, [categories, query]);

  function openCreate() {
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(category: Category) {
    setForm({
      id: category.id,
      name: category.name,
      nameBn: category.nameBn ?? "",
      parentId: category.parentId ?? "",
      sortOrder: String(category.sortOrder),
    });
    setFormError("");
    setModalOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    if (form.name.trim().length < 1) {
      setFormError(isBn ? "ক্যাটাগরির নাম লিখুন।" : "Enter a category name.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        name: form.name.trim(),
        nameBn: form.nameBn.trim() || null,
        parentId: form.id ? undefined : form.parentId || null,
        sortOrder: Number(form.sortOrder) || 0,
      };
      const response = await fetch(
        form.id
          ? `/api/v1/shops/${shopId}/categories/${form.id}`
          : `/api/v1/shops/${shopId}/categories`,
        {
          method: form.id ? "PATCH" : "POST",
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
            (isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save category."),
        );
        return;
      }
      setModalOpen(false);
      setNotice(isBn ? "ক্যাটাগরি সংরক্ষণ হয়েছে।" : "Category saved.");
      await load();
    } catch {
      setFormError(isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save category.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(category: Category) {
    if (!shopId) return;
    if (
      !window.confirm(
        isBn
          ? `"${category.name}" মুছে ফেলবেন?`
          : `Delete "${category.name}"? Products will remain without a category.`,
      )
    ) {
      return;
    }
    setDeletingId(category.id);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/categories/${category.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) {
        setError(isBn ? "মুছে ফেলা যায়নি।" : "Could not delete category.");
        return;
      }
      setNotice(isBn ? "ক্যাটাগরি মুছে ফেলা হয়েছে।" : "Category deleted.");
      await load();
    } catch {
      setError(isBn ? "মুছে ফেলা যায়নি।" : "Could not delete category.");
    } finally {
      setDeletingId("");
    }
  }

  const columns = [
    { header: isBn ? "নাম" : "Name", value: (row: Category) => row.name },
    { header: isBn ? "বাংলা নাম" : "Bangla name", value: (row: Category) => row.nameBn ?? "" },
    { header: isBn ? "পণ্য" : "Products", value: (row: Category) => row._count.products },
    { header: isBn ? "সাব-ক্যাটাগরি" : "Subcategories", value: (row: Category) => row._count.children },
    { header: isBn ? "ক্রম" : "Sort order", value: (row: Category) => row.sortOrder },
    {
      header: isBn ? "অবস্থা" : "Status",
      value: (row: Category) => (row.archivedAt ? "ARCHIVED" : "ACTIVE"),
    },
  ];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "ক্যাটালগ" : "Catalog"}
        title={isBn ? "ক্যাটাগরি" : "Categories"}
        subtitle={
          isBn
            ? "পণ্যের ক্যাটাগরি তৈরি, সম্পাদনা ও সংগঠিত করুন।"
            : "Create, edit, and organize product categories."
        }
        actions={
          <>
            <Button
              icon="download"
              onClick={() =>
                void exportExcelSmart("categories", columns, filtered, "Categories")
              }
              variant="secondary"
            >
              {isBn ? "Excel" : "Excel"}
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "categories",
                  title: isBn ? "ক্যাটাগরি তালিকা" : "Categories",
                  columns,
                  rows: filtered,
                })
              }
              variant="secondary"
            >
              PDF
            </Button>
            {canWrite ? (
              <Button icon="plus" onClick={openCreate}>
                {isBn ? "নতুন ক্যাটাগরি" : "New category"}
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
                aria-label={isBn ? "ক্যাটাগরি খুঁজুন" : "Search categories"}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isBn ? "ক্যাটাগরি খুঁজুন..." : "Search categories..."}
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
              <label className="toggle-row">
                <input
                  checked={showArchived}
                  onChange={(event) => setShowArchived(event.target.checked)}
                  type="checkbox"
                />
                <span>{isBn ? "আর্কাইভসহ" : "Include archived"}</span>
              </label>
            </div>
          </div>

          {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
          {notice ? <InlineNotice>{notice}</InlineNotice> : null}

          {loading ? (
            <SkeletonTable rows={6} columns={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="categories"
              title={isBn ? "কোনো ক্যাটাগরি নেই" : "No categories found"}
              description={
                isBn
                  ? "পণ্য সংগঠিত করতে প্রথম ক্যাটাগরি তৈরি করুন।"
                  : "Create your first category to organize products."
              }
              action={
                canWrite ? (
                  <Button icon="plus" onClick={openCreate}>
                    {isBn ? "নতুন ক্যাটাগরি" : "New category"}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isBn ? "ক্যাটাগরি" : "Category"}</th>
                    <th>{isBn ? "পণ্য" : "Products"}</th>
                    <th>{isBn ? "সাব-ক্যাটাগরি" : "Subcategories"}</th>
                    <th>{isBn ? "ক্রম" : "Order"}</th>
                    <th>{isBn ? "অবস্থা" : "Status"}</th>
                    <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((category) => (
                    <tr key={category.id}>
                      <td>
                        <strong>{category.name}</strong>
                        {category.nameBn ? <small>{category.nameBn}</small> : null}
                      </td>
                      <td>{category._count.products}</td>
                      <td>{category._count.children}</td>
                      <td>{category.sortOrder}</td>
                      <td>
                        <Badge tone={category.archivedAt ? "neutral" : "success"}>
                          {category.archivedAt
                            ? isBn
                              ? "আর্কাইভড"
                              : "Archived"
                            : isBn
                              ? "সক্রিয়"
                              : "Active"}
                        </Badge>
                      </td>
                      <td>
                        {canWrite ? (
                          <div className="row-actions">
                            <Button
                              icon="edit"
                              onClick={() => openEdit(category)}
                              variant="ghost"
                            >
                              {isBn ? "সম্পাদনা" : "Edit"}
                            </Button>
                            <Button
                              busy={deletingId === category.id}
                              icon="trash"
                              onClick={() => void remove(category)}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        footer={
          <>
            <Button onClick={() => setModalOpen(false)} type="button" variant="secondary">
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button busy={saving} form="category-form" icon="save" type="submit">
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        title={
          form.id
            ? isBn
              ? "ক্যাটাগরি সম্পাদনা"
              : "Edit category"
            : isBn
              ? "নতুন ক্যাটাগরি"
              : "New category"
        }
      >
        <form className="auth-form" id="category-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="category-name">{isBn ? "নাম" : "Name"}</label>
            <input
              autoFocus
              id="category-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="category-name-bn">
              {isBn ? "বাংলা নাম (ঐচ্ছিক)" : "Bangla name (optional)"}
            </label>
            <input
              id="category-name-bn"
              onChange={(event) => setForm({ ...form, nameBn: event.target.value })}
              value={form.nameBn}
            />
          </div>
          {!form.id ? (
            <SearchableSelect
              label={isBn ? "প্যারেন্ট ক্যাটাগরি" : "Parent category"}
              onChange={(value) => setForm({ ...form, parentId: value })}
              options={parentOptions}
              value={form.parentId}
            />
          ) : null}
          <div className="field">
            <label htmlFor="category-order">{isBn ? "ক্রম" : "Sort order"}</label>
            <input
              id="category-order"
              min={0}
              onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
              type="number"
              value={form.sortOrder}
            />
          </div>
          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
          {saving ? <Spinner label="Saving" /> : null}
        </form>
      </Modal>
    </section>
  );
}
