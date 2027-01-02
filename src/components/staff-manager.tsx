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
  PasswordInput,
  SearchableSelect,
  SkeletonTable,
  statusTone,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";
import { exportExcelSmart, exportPdf } from "@/lib/export";

type ShopOption = { id: string; name: string };
type StaffRecord = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  userStatus: string;
  status: string;
  roleId: string;
  roleName: string;
  isOwner: boolean;
  createdAt: string;
};
type RoleOption = { id: string; name: string; isSystem: boolean; isOwner: boolean };
type CustomerSummary = { id: string; name: string; phone: string | null; email: string | null };

type StaffForm = {
  id: string | null;
  name: string;
  email: string;
  phone: string;
  password: string;
  roleId: string;
};

const emptyStaff: StaffForm = {
  id: null,
  name: "",
  email: "",
  phone: "",
  password: "",
  roleId: "",
};

export function StaffManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [tab, setTab] = useState<"staff" | "customers">("staff");
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<StaffForm>(emptyStaff);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerForm, setCustomerForm] = useState({ name: "", phone: "", email: "", address: "" });
  const [customerError, setCustomerError] = useState("");
  const [customerSaving, setCustomerSaving] = useState(false);

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError("");
    try {
      const [staffRes, customerRes] = await Promise.all([
        fetch(`/api/v1/shops/${shopId}/staff`, { cache: "no-store", credentials: "same-origin" }),
        fetch(`/api/v1/shops/${shopId}/customers`, { cache: "no-store", credentials: "same-origin" }),
      ]);
      const staffResult = (await staffRes.json()) as {
        staff?: StaffRecord[];
        roles?: RoleOption[];
        error?: { message?: string };
      };
      if (staffRes.ok) {
        setStaff(staffResult.staff ?? []);
        const assignable = (staffResult.roles ?? []).filter((role) => !role.isOwner);
        setRoles(assignable);
        setForm((current) => ({
          ...current,
          roleId: current.roleId || assignable[0]?.id || "",
        }));
      } else {
        setError(staffResult.error?.message ?? (isBn ? "কর্মী তথ্য লোড করা যায়নি।" : "Could not load staff."));
      }
      if (customerRes.ok) {
        const customerResult = (await customerRes.json()) as { customers?: CustomerSummary[] };
        setCustomers(customerResult.customers ?? []);
      }
    } catch {
      setError(isBn ? "কর্মী তথ্য লোড করা যায়নি।" : "Could not load staff.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const roleOptions = useMemo(
    () => roles.map((role) => ({ value: role.id, label: role.name })),
    [roles],
  );

  const filteredStaff = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return staff;
    return staff.filter((member) =>
      `${member.name} ${member.email} ${member.phone} ${member.roleName}`
        .toLowerCase()
        .includes(needle),
    );
  }, [staff, query]);

  function openCreate() {
    setForm({ ...emptyStaff, roleId: roles[0]?.id ?? "" });
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(member: StaffRecord) {
    setForm({
      id: member.id,
      name: member.name,
      email: member.email,
      phone: member.phone,
      password: "",
      roleId: member.roleId,
    });
    setFormError("");
    setModalOpen(true);
  }

  async function submitStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    setSaving(true);
    setFormError("");
    try {
      const body = form.id
        ? {
            name: form.name.trim(),
            phone: form.phone.trim(),
            roleId: form.roleId,
          }
        : {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            password: form.password,
            roleId: form.roleId,
          };
      const response = await fetch(
        form.id
          ? `/api/v1/shops/${shopId}/staff/${form.id}`
          : `/api/v1/shops/${shopId}/staff`,
        {
          method: form.id ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save staff member."),
        );
        return;
      }
      setModalOpen(false);
      setNotice(isBn ? "কর্মী সংরক্ষণ হয়েছে।" : "Staff member saved.");
      await load();
    } catch {
      setFormError(isBn ? "সংরক্ষণ করা যায়নি।" : "Could not save staff member.");
    } finally {
      setSaving(false);
    }
  }

  async function removeStaff(member: StaffRecord) {
    if (!shopId || member.isOwner) return;
    if (
      !window.confirm(
        isBn
          ? `${member.name} কে সরিয়ে দেবেন?`
          : `Remove ${member.name} from this store?`,
      )
    ) {
      return;
    }
    setDeletingId(member.id);
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/staff/${member.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) {
        setError(isBn ? "সরিয়ে ফেলা যায়নি।" : "Could not remove staff member.");
        return;
      }
      setNotice(isBn ? "কর্মী সরানো হয়েছে।" : "Staff member removed.");
      await load();
    } finally {
      setDeletingId("");
    }
  }

  async function submitCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    setCustomerSaving(true);
    setCustomerError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/customers`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customerForm),
      });
      const result = (await response.json()) as {
        error?: { message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setCustomerError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "গ্রাহক তৈরি করা যায়নি।" : "Could not create customer."),
        );
        return;
      }
      setCustomerModalOpen(false);
      setCustomerForm({ name: "", phone: "", email: "", address: "" });
      setNotice(isBn ? "গ্রাহক তৈরি হয়েছে।" : "Customer created.");
      await load();
    } catch {
      setCustomerError(isBn ? "গ্রাহক তৈরি করা যায়নি।" : "Could not create customer.");
    } finally {
      setCustomerSaving(false);
    }
  }

  const columns = [
    { header: isBn ? "নাম" : "Name", value: (row: StaffRecord) => row.name },
    { header: "Email", value: (row: StaffRecord) => row.email },
    { header: isBn ? "ফোন" : "Phone", value: (row: StaffRecord) => row.phone },
    { header: isBn ? "রোল" : "Role", value: (row: StaffRecord) => row.roleName },
    { header: isBn ? "অবস্থা" : "Status", value: (row: StaffRecord) => row.status },
  ];

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "মানুষ" : "People"}
        title={isBn ? "কর্মী ও এইচআর" : "Staff & HR"}
        subtitle={
          isBn
            ? "স্টোর কর্মী, ভূমিকা ও গ্রাহক অ্যাকাউন্ট পরিচালনা করুন।"
            : "Manage store staff, their roles, and customer records."
        }
        actions={
          <>
            <Button
              icon="customers"
              onClick={() => {
                setCustomerModalOpen(true);
                setCustomerError("");
              }}
              variant="secondary"
            >
              {isBn ? "নতুন গ্রাহক" : "New customer"}
            </Button>
            <Button
              icon="download"
              onClick={() => void exportExcelSmart("staff", columns, filteredStaff, "Staff")}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              icon="file"
              onClick={() =>
                void exportPdf({
                  filename: "staff",
                  title: isBn ? "কর্মী তালিকা" : "Staff directory",
                  columns,
                  rows: filteredStaff,
                })
              }
              variant="secondary"
            >
              PDF
            </Button>
            <Button icon="plus" onClick={openCreate}>
              {isBn ? "নতুন কর্মী" : "Add staff"}
            </Button>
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
              aria-selected={tab === "staff"}
              className={`settings-tab${tab === "staff" ? " is-active" : ""}`}
              onClick={() => setTab("staff")}
              role="tab"
              type="button"
            >
              <Icon name="staff" /> {isBn ? "কর্মী" : "Staff"} ({staff.length})
            </button>
            <button
              aria-selected={tab === "customers"}
              className={`settings-tab${tab === "customers" ? " is-active" : ""}`}
              onClick={() => setTab("customers")}
              role="tab"
              type="button"
            >
              <Icon name="customers" /> {isBn ? "গ্রাহক" : "Customers"} ({customers.length})
            </button>
          </div>

          <div className="panel">
            <div className="table-toolbar">
              <div className="toolbar-search">
                <Icon name="search" />
                <input
                  aria-label={isBn ? "খুঁজুন" : "Search"}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    tab === "staff"
                      ? isBn
                        ? "কর্মী খুঁজুন..."
                        : "Search staff..."
                      : isBn
                        ? "গ্রাহক খুঁজুন..."
                        : "Search customers..."
                  }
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
            ) : tab === "staff" ? (
              filteredStaff.length === 0 ? (
                <EmptyState
                  icon="staff"
                  title={isBn ? "কোনো কর্মী নেই" : "No staff members yet"}
                  action={
                    <Button icon="plus" onClick={openCreate}>
                      {isBn ? "কর্মী যোগ করুন" : "Add staff"}
                    </Button>
                  }
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{isBn ? "কর্মী" : "Member"}</th>
                        <th>{isBn ? "যোগাযোগ" : "Contact"}</th>
                        <th>{isBn ? "রোল" : "Role"}</th>
                        <th>{isBn ? "অবস্থা" : "Status"}</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStaff.map((member) => (
                        <tr key={member.id}>
                          <td>
                            <div className="person-cell">
                              <span className="user-avatar">
                                {member.name.slice(0, 2).toUpperCase()}
                              </span>
                              <div>
                                <strong>{member.name}</strong>
                                <small>{member.email}</small>
                              </div>
                            </div>
                          </td>
                          <td>{member.phone || "—"}</td>
                          <td>
                            <Badge tone={member.isOwner ? "primary" : "info"}>
                              {member.roleName}
                            </Badge>
                          </td>
                          <td>
                            <Badge tone={statusTone(member.status)}>{member.status}</Badge>
                          </td>
                          <td>
                            {member.isOwner ? (
                              <span className="catalog-muted">
                                {isBn ? "মালিক" : "Store owner"}
                              </span>
                            ) : (
                              <div className="row-actions">
                                <Button
                                  icon="edit"
                                  onClick={() => openEdit(member)}
                                  variant="ghost"
                                >
                                  {isBn ? "সম্পাদনা" : "Edit"}
                                </Button>
                                <Button
                                  busy={deletingId === member.id}
                                  icon="trash"
                                  onClick={() => void removeStaff(member)}
                                  variant="ghost"
                                >
                                  {isBn ? "সরান" : "Remove"}
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : customers.length === 0 ? (
              <EmptyState
                icon="customers"
                title={isBn ? "কোনো গ্রাহক নেই" : "No customers yet"}
                action={
                  <Button
                    icon="plus"
                    onClick={() => {
                      setCustomerModalOpen(true);
                      setCustomerError("");
                    }}
                  >
                    {isBn ? "গ্রাহক যোগ করুন" : "Add customer"}
                  </Button>
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{isBn ? "নাম" : "Name"}</th>
                        <th>{isBn ? "ফোন" : "Phone"}</th>
                        <th>Email</th>
                        <th style={{ textAlign: "right" }}>{isBn ? "কার্যক্রম" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customers
                        .filter((customer) =>
                          `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""}`
                            .toLowerCase()
                            .includes(query.trim().toLowerCase()),
                        )
                        .map((customer) => (
                          <tr key={customer.id}>
                            <td>
                              <strong>{customer.name}</strong>
                            </td>
                            <td>{customer.phone || "—"}</td>
                            <td>{customer.email || "—"}</td>
                            <td style={{ textAlign: "right" }}>
                              <Link className="secondary-button" href="/customers">
                                {isBn ? "বিস্তারিত" : "Open"}
                              </Link>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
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
            <Button busy={saving} form="staff-form" icon="save" type="submit">
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        subtitle={
          form.id
            ? isBn
              ? "নাম, ফোন ও রোল হালনাগাদ করুন।"
              : "Update name, phone, and role."
            : isBn
              ? "কর্মীর অ্যাকাউন্ট তৈরি করুন এবং রোল নির্ধারণ করুন।"
              : "Create a staff login and assign a role."
        }
        title={
          form.id
            ? isBn
              ? "কর্মী সম্পাদনা"
              : "Edit staff member"
            : isBn
              ? "নতুন কর্মী"
              : "Add staff member"
        }
      >
        <form className="auth-form" id="staff-form" onSubmit={submitStaff}>
          <div className="field">
            <label htmlFor="staff-name">{isBn ? "পূর্ণ নাম" : "Full name"}</label>
            <input
              autoFocus
              id="staff-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              value={form.name}
            />
          </div>
          {!form.id ? (
            <>
              <div className="field">
                <label htmlFor="staff-email">Email</label>
                <input
                  autoComplete="email"
                  id="staff-email"
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  required
                  type="email"
                  value={form.email}
                />
              </div>
              <PasswordInput
                autoComplete="new-password"
                label={isBn ? "প্রাথমিক পাসওয়ার্ড" : "Initial password"}
                minLength={12}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required
                value={form.password}
              />
            </>
          ) : null}
          <div className="field">
            <label htmlFor="staff-phone">{isBn ? "ফোন (ঐচ্ছিক)" : "Phone (optional)"}</label>
            <input
              id="staff-phone"
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="01XXXXXXXXX"
              value={form.phone}
            />
          </div>
          <SearchableSelect
            label={isBn ? "রোল" : "Role"}
            onChange={(value) => setForm({ ...form, roleId: value })}
            options={roleOptions}
            value={form.roleId}
            emptyLabel={isBn ? "কোনো রোল নেই" : "No roles available"}
          />
          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
        </form>
      </Modal>

      <Modal
        footer={
          <>
            <Button
              onClick={() => setCustomerModalOpen(false)}
              type="button"
              variant="secondary"
            >
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button busy={customerSaving} form="customer-form" icon="save" type="submit">
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setCustomerModalOpen(false)}
        open={customerModalOpen}
        title={isBn ? "নতুন গ্রাহক" : "New customer"}
      >
        <form className="auth-form" id="customer-form" onSubmit={submitCustomer}>
          <div className="field">
            <label htmlFor="quick-customer-name">{isBn ? "নাম" : "Name"}</label>
            <input
              autoFocus
              id="quick-customer-name"
              onChange={(event) => setCustomerForm({ ...customerForm, name: event.target.value })}
              required
              value={customerForm.name}
            />
          </div>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="quick-customer-phone">{isBn ? "ফোন" : "Phone"}</label>
              <input
                id="quick-customer-phone"
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, phone: event.target.value })
                }
                value={customerForm.phone}
              />
            </div>
            <div className="field">
              <label htmlFor="quick-customer-email">Email</label>
              <input
                id="quick-customer-email"
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, email: event.target.value })
                }
                type="email"
                value={customerForm.email}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="quick-customer-address">
              {isBn ? "ঠিকানা (ঐচ্ছিক)" : "Address (optional)"}
            </label>
            <input
              id="quick-customer-address"
              onChange={(event) =>
                setCustomerForm({ ...customerForm, address: event.target.value })
              }
              value={customerForm.address}
            />
          </div>
          {customerError ? <InlineNotice kind="error">{customerError}</InlineNotice> : null}
        </form>
      </Modal>
    </section>
  );
}
