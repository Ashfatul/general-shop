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
  formatMinor,
  statusTone,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf, importSpreadsheetFile, pickColumn } from "@/lib/export";

type ShopOption = { id: string; name: string };
type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};
type ActivityRow = {
  id: string;
  receiptNumber: string;
  businessDate: string;
  totalMinor: string;
  status: string;
  paymentMethods: string[];
};

type CustomerForm = {
  id: string | null;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
};

const emptyForm: CustomerForm = {
  id: null,
  name: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

export function CustomersManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [currency, setCurrency] = useState("BDT");
  const [canWrite, setCanWrite] = useState(true);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/customers`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        currency?: string;
        canWrite?: boolean;
        customers?: Customer[];
        activity?: ActivityRow[];
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "তথ্য লোড করা যায়নি।" : "Could not load customers."));
        return;
      }
      setCurrency(result.currency ?? "BDT");
      setCanWrite(result.canWrite !== false);
      setCustomers(result.customers ?? []);
      setActivity(result.activity ?? []);
    } catch {
      setError(isBn ? "তথ্য লোড করা যায়নি।" : "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((customer) =>
      `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""} ${customer.address ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [customers, query]);

  function openCreate() {
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(customer: Customer) {
    setForm({
      id: customer.id,
      name: customer.name,
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      address: customer.address ?? "",
      notes: customer.notes ?? "",
    });
    setFormError("");
    setModalOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    setSaving(true);
    setFormError("");
    try {
      const response = await fetch(
        form.id
          ? `/api/v1/shops/${shopId}/customers/${form.id}`
          : `/api/v1/shops/${shopId}/customers`,
        {
          method: form.id ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            phone: form.phone.trim(),
            email: form.email.trim(),
            address: form.address.trim(),
            notes: form.notes.trim(),
          }),
        },
      );
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "গ্রাহক সংরক্ষণ করা যায়নি।" : "Could not save customer."),
        );
        return;
      }
      setModalOpen(false);
      setNotice(isBn ? "গ্রাহক সংরক্ষণ হয়েছে।" : "Customer saved.");
      await load();
    } catch {
      setFormError(isBn ? "গ্রাহক সংরক্ষণ করা যায়নি।" : "Could not save customer.");
    } finally {
      setSaving(false);
    }
  }

  async function removeCustomer(customer: Customer) {
    if (!shopId) return;
    if (
      !window.confirm(
        isBn ? `${customer.name} মুছে ফেলবেন?` : `Delete customer "${customer.name}"?`,
      )
    ) {
      return;
    }
    setDeletingId(customer.id);
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/customers/${customer.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) {
        setError(isBn ? "মুছে ফেলা যায়নি।" : "Could not delete customer.");
        return;
      }
      setNotice(isBn ? "গ্রাহক মুছে ফেলা হয়েছে।" : "Customer deleted.");
      await load();
    } finally {
      setDeletingId("");
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !shopId) return;
    setImporting(true);
    setError("");
    setNotice("");
    try {
      const rows = await importSpreadsheetFile(file);
      let imported = 0;
      for (const row of rows) {
        const name = pickColumn(row, ["name", "customer", "fullname"]);
        if (!name) continue;
        const response = await fetch(`/api/v1/shops/${shopId}/customers`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            phone: pickColumn(row, ["phone", "mobile"]),
            email: pickColumn(row, ["email"]),
            address: pickColumn(row, ["address"]),
            notes: pickColumn(row, ["notes", "note"]),
          }),
        });
        if (response.ok) imported += 1;
      }
      setNotice(
        isBn ? `${imported} গ্রাহক আমদানি হয়েছে।` : `Imported ${imported} customer(s).`,
      );
      await load();
    } catch {
      setError(isBn ? "ফাইল আমদানি করা যায়নি।" : "Could not import the file.");
    } finally {
      setImporting(false);
    }
  }

  const columns = [
    { header: "Name", value: (row: Customer) => row.name },
    { header: "Phone", value: (row: Customer) => row.phone ?? "" },
    { header: "Email", value: (row: Customer) => row.email ?? "" },
    { header: "Address", value: (row: Customer) => row.address ?? "" },
    { header: "Notes", value: (row: Customer) => row.notes ?? "" },
  ];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "মানুষ" : "People"}
        title={isBn ? "গ্রাহক" : "Customers"}
        subtitle={
          isBn
            ? "গ্রাহক তালিকা, যোগাযোগ তথ্য ও সাম্প্রতিক লেনদেন দেখুন।"
            : "Manage customer records, contact details, and recent activity."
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
              onClick={() => void exportExcelSmart("customers", columns, filtered, "Customers")}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "customers",
                  title: isBn ? "গ্রাহক তালিকা" : "Customers",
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
                {isBn ? "নতুন গ্রাহক" : "New customer"}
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
          <div className="panel">
            <div className="table-toolbar">
              <div className="toolbar-search">
                <Icon name="search" />
                <input
                  aria-label={isBn ? "গ্রাহক খুঁজুন" : "Search customers"}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={isBn ? "নাম, ফোন বা ইমেইল..." : "Name, phone, or email..."}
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
            {notice ? <InlineNotice>{notice}</InlineNotice> : null}

            {loading ? (
              <SkeletonTable rows={6} columns={5} />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon="customers"
                title={isBn ? "কোনো গ্রাহক নেই" : "No customers yet"}
                description={
                  isBn
                    ? "নতুন গ্রাহক যোগ করুন অথবা Excel থেকে আমদানি করুন।"
                    : "Add a customer or import them from an Excel file."
                }
                action={
                  canWrite ? (
                    <Button icon="plus" onClick={openCreate}>
                      {isBn ? "নতুন গ্রাহক" : "New customer"}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isBn ? "গ্রাহক" : "Customer"}</th>
                      <th>{isBn ? "যোগাযোগ" : "Contact"}</th>
                      <th>{isBn ? "ঠিকানা" : "Address"}</th>
                      <th>{isBn ? "যোগদান" : "Added"}</th>
                      <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <div className="person-cell">
                            <span className="user-avatar">
                              {customer.name.slice(0, 2).toUpperCase()}
                            </span>
                            <div>
                              <strong>{customer.name}</strong>
                              {customer.notes ? <small>{customer.notes}</small> : null}
                            </div>
                          </div>
                        </td>
                        <td>
                          {customer.phone || "—"}
                          {customer.email ? <small>{customer.email}</small> : null}
                        </td>
                        <td>{customer.address || "—"}</td>
                        <td>{new Date(customer.createdAt).toLocaleDateString()}</td>
                        <td>
                          {canWrite ? (
                            <div className="row-actions">
                              <Button
                                icon="edit"
                                onClick={() => openEdit(customer)}
                                variant="ghost"
                              >
                                {isBn ? "সম্পাদনা" : "Edit"}
                              </Button>
                              <Button
                                busy={deletingId === customer.id}
                                icon="trash"
                                onClick={() => void removeCustomer(customer)}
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

          <div className="panel">
            <div className="chart-card-head">
              <div>
                <h2>{isBn ? "সাম্প্রতিক বিক্রয় কার্যক্রম" : "Recent sales activity"}</h2>
                <p>
                  {isBn
                    ? "সর্বশেষ রেকর্ডকৃত রসিদ ও পেমেন্ট মাধ্যম"
                    : "Latest recorded receipts and payment methods"}
                </p>
              </div>
              <Link className="secondary-button" href="/orders">
                <Icon className="button-icon" name="orders" />
                <span>{isBn ? "সব অর্ডার" : "All orders"}</span>
              </Link>
            </div>
            {activity.length === 0 ? (
              <EmptyState
                icon="orders"
                title={isBn ? "কোনো লেনদেন নেই" : "No transactions recorded yet"}
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isBn ? "রসিদ" : "Receipt"}</th>
                      <th>{isBn ? "তারিখ" : "Date"}</th>
                      <th>{isBn ? "পেমেন্ট" : "Payment"}</th>
                      <th>{isBn ? "অবস্থা" : "Status"}</th>
                      <th style={{ textAlign: "right" }}>{isBn ? "মোট" : "Total"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.receiptNumber}</strong>
                        </td>
                        <td>{row.businessDate}</td>
                        <td>{row.paymentMethods.join(", ") || "—"}</td>
                        <td>
                          <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>
                          {formatMinor(row.totalMinor, currency, isBn ? "bn-BD" : "en-US")}
                        </td>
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
            <Button onClick={() => setModalOpen(false)} type="button" variant="secondary">
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button busy={saving} form="customer-edit-form" icon="save" type="submit">
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        title={
          form.id
            ? isBn
              ? "গ্রাহক সম্পাদনা"
              : "Edit customer"
            : isBn
              ? "নতুন গ্রাহক"
              : "New customer"
        }
      >
        <form className="auth-form" id="customer-edit-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="customer-name">{isBn ? "নাম" : "Name"}</label>
            <input
              autoFocus
              id="customer-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              value={form.name}
            />
          </div>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="customer-phone">{isBn ? "ফোন" : "Phone"}</label>
              <input
                id="customer-phone"
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                value={form.phone}
              />
            </div>
            <div className="field">
              <label htmlFor="customer-email">Email</label>
              <input
                id="customer-email"
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                type="email"
                value={form.email}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="customer-address">{isBn ? "ঠিকানা" : "Address"}</label>
            <input
              id="customer-address"
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              value={form.address}
            />
          </div>
          <div className="field">
            <label htmlFor="customer-notes">{isBn ? "নোট" : "Notes"}</label>
            <textarea
              id="customer-notes"
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              rows={3}
              value={form.notes}
            />
          </div>
          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
        </form>
      </Modal>
    </section>
  );
}
