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
  PageHeader,
  SearchableSelect,
  SkeletonTable,
  statusTone,
} from "@/components/ui";
import {
  exportExcelSmart,
  exportPdf,
  type ExportColumn,
} from "@/lib/export";

type ReviewStatus =
  | "DRAFT"
  | "PENDING"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED";

type ServiceStatus =
  | "SETUP_ONLY"
  | "ACTIVE"
  | "READ_ONLY"
  | "SUSPENDED"
  | "CLOSED";

type PlatformStore = {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  contactPhone: string | null;
  timezone: string;
  defaultLocale: string;
  reviewStatus: ReviewStatus;
  serviceStatus: ServiceStatus;
  createdAt: string;
  ownerEmail: string;
  address: string;
  publishedAt: string | null;
  publishedVersion: number | null;
};

type ApiResponse = {
  stores?: PlatformStore[];
  store?: PlatformStore;
  error?: { code?: string; message?: string };
};

const REVIEW_OPTIONS: ReviewStatus[] = [
  "DRAFT",
  "PENDING",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
];

const SERVICE_OPTIONS: ServiceStatus[] = [
  "SETUP_ONLY",
  "ACTIVE",
  "READ_ONLY",
  "SUSPENDED",
  "CLOSED",
];

type Draft = {
  reviewStatus: ReviewStatus;
  serviceStatus: ServiceStatus;
  reason: string;
};

function makeDraft(store: PlatformStore): Draft {
  return {
    reviewStatus: store.reviewStatus,
    serviceStatus: store.serviceStatus,
    reason: "",
  };
}

export function PlatformStoreManager() {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [stores, setStores] = useState<PlatformStore[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  const load = useCallback(
    async (search?: string) => {
      setLoading(true);
      setError("");
      try {
        const trimmed = (search ?? "").trim();
        const url = trimmed
          ? `/api/v1/platform/stores?q=${encodeURIComponent(trimmed)}`
          : "/api/v1/platform/stores";
        const response = await fetch(url, {
          cache: "no-store",
          credentials: "same-origin",
        });
        const result = (await response.json()) as ApiResponse;
        if (!response.ok) {
          if (result.error?.code === "UNAUTHENTICATED") {
            setError(
              isBn
                ? "স্টোর পরিচালনা করতে সাইন ইন করুন।"
                : "Sign in to manage stores.",
            );
          } else if (result.error?.code === "MFA_REQUIRED") {
            setError(
              isBn
                ? "স্টোর পরিচালনার আগে টু-ফ্যাক্টর যাচাইকরণ সম্পন্ন করুন।"
                : "Verify two-factor authentication before managing stores.",
            );
          } else if (result.error?.code === "FORBIDDEN") {
            setError(
              isBn
                ? "শুধুমাত্র প্ল্যাটফর্ম সুপার অ্যাডমিন স্টোর পরিচালনা করতে পারেন।"
                : "Only a platform super admin can manage stores.",
            );
          } else {
            setError(
              result.error?.message ??
                (isBn
                  ? "স্টোরের তালিকা লোড করা যায়নি।"
                  : "Could not load stores."),
            );
          }
          return;
        }
        const list = result.stores ?? [];
        setStores(list);
        setDrafts(Object.fromEntries(list.map((store) => [store.id, makeDraft(store)])));
      } catch {
        setError(
          isBn ? "স্টোরের তালিকা লোড করা যায়নি।" : "Could not load stores.",
        );
      } finally {
        setLoading(false);
      }
    },
    [isBn],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(query);
  }

  async function saveStore(store: PlatformStore) {
    const draft = drafts[store.id];
    if (!draft) return;

    const trimmedReason = draft.reason.trim();
    if (trimmedReason.length < 5) {
      setError(
        isBn
          ? "পরিবর্তনের কারণ কমপক্ষে ৫ অক্ষরের হতে হবে।"
          : "Enter a reason of at least 5 characters.",
      );
      return;
    }

    setSavingId(store.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/platform/stores/${store.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewStatus: draft.reviewStatus,
          serviceStatus: draft.serviceStatus,
          reason: trimmedReason,
        }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.store) {
        setError(
          result.error?.message ??
            (isBn
              ? "স্টোরের অবস্থা হালনাগাদ করা যায়নি।"
              : "Could not update store status."),
        );
        return;
      }
      const updated = result.store;
      setStores((current) =>
        current.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
      setDrafts((current) => ({ ...current, [updated.id]: makeDraft(updated) }));
      setNotice(
        isBn
          ? `${updated.name} এর অবস্থা সংরক্ষণ করা হয়েছে।`
          : `Updated status for ${updated.name}.`,
      );
    } catch {
      setError(
        isBn
          ? "স্টোরের অবস্থা হালনাগাদ করা যায়নি।"
          : "Could not update store status.",
      );
    } finally {
      setSavingId("");
    }
  }

  const exportColumns: ExportColumn<PlatformStore>[] = useMemo(
    () => [
      { header: "Store", value: (row) => row.name },
      { header: "Slug", value: (row) => row.slug },
      { header: "Owner", value: (row) => row.ownerEmail },
      { header: "Business type", value: (row) => row.businessType },
      { header: "Review", value: (row) => row.reviewStatus },
      { header: "Service", value: (row) => row.serviceStatus },
      { header: "Published", value: (row) => (row.publishedAt ? "Yes" : "No") },
      { header: "Created", value: (row) => row.createdAt.slice(0, 10) },
    ],
    [],
  );

  function exportStoresExcel() {
    void exportExcelSmart("platform-stores", exportColumns, stores, "Stores");
  }

  function exportStoresPdf() {
    void exportPdf({
      filename: "platform-stores",
      title: isBn ? "প্ল্যাটফর্ম স্টোর তালিকা" : "Platform stores",
      subtitle: `${stores.length} ${isBn ? "স্টোর" : "store(s)"}`,
      columns: exportColumns,
      rows: stores,
    });
  }

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "প্ল্যাটফর্ম" : "Platform"}
        title={isBn ? "স্টোর ব্যবস্থাপনা" : "Platform store management"}
        subtitle={
          isBn
            ? "সুপার অ্যাডমিন হিসেবে স্টোর পর্যালোচনা, অনুমোদন, সক্রিয় বা স্থগিত করুন।"
            : "Review, approve, activate, or suspend stores as a platform super admin."
        }
        actions={
          <>
            <Button
              disabled={stores.length === 0}
              icon="download"
              onClick={exportStoresExcel}
              variant="secondary"
            >
              Excel
            </Button>
            <Button
              disabled={stores.length === 0}
              icon="download"
              onClick={exportStoresPdf}
              variant="secondary"
            >
              PDF
            </Button>
            <Link className="secondary-button" href="/platform/permissions">
              <Icon className="button-icon" name="shield" />
              <span>{isBn ? "গ্লোবাল পারমিশন" : "Global permissions"}</span>
            </Link>
            <Link className="primary-button" href="/onboarding">
              <Icon className="button-icon" name="plus" />
              <span>{isBn ? "নতুন স্টোর" : "New store"}</span>
            </Link>
          </>
        }
      />

      {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
      {notice ? <InlineNotice>{notice}</InlineNotice> : null}

      <div className="panel">
        <form className="table-toolbar" onSubmit={handleSearch}>
          <div className="toolbar-search">
            <Icon name="search" />
            <input
              aria-label={isBn ? "স্টোর খুঁজুন" : "Search stores"}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                isBn
                  ? "স্টোরের নাম বা স্লাগ দিয়ে খুঁজুন"
                  : "Search by store name or slug"
              }
              value={query}
            />
          </div>
          <div className="toolbar-group">
            <Button busy={loading} icon="search" type="submit" variant="secondary">
              {isBn ? "খুঁজুন" : "Search"}
            </Button>
            {query ? (
              <Button
                icon="x"
                onClick={() => {
                  setQuery("");
                  void load("");
                }}
                variant="ghost"
              >
                {isBn ? "মুছুন" : "Clear"}
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      {loading ? (
        <div className="panel">
          <SkeletonTable columns={4} rows={5} />
        </div>
      ) : stores.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="store"
            title={isBn ? "কোনো স্টোর পাওয়া যায়নি" : "No stores found"}
            description={
              query
                ? isBn
                  ? "অন্য নাম বা স্লাগ দিয়ে খুঁজুন।"
                  : "Try a different name or slug."
                : isBn
                  ? "এখনো কোনো স্টোর তৈরি হয়নি।"
                  : "No stores have been created yet."
            }
          />
        </div>
      ) : (
        <div className="platform-store-list">
          {stores.map((store) => {
            const draft = drafts[store.id] ?? makeDraft(store);
            const isSaving = savingId === store.id;
            return (
              <article className="panel platform-store-card" key={store.id}>
                <div className="platform-store-head">
                  <div className="person-cell">
                    <span className="user-avatar">
                      {store.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <h3>{store.name}</h3>
                      <small>
                        <code>{store.slug}</code> · {store.ownerEmail}
                      </small>
                    </div>
                  </div>
                  <div className="badge-row">
                    <Badge tone={statusTone(store.reviewStatus)}>
                      {store.reviewStatus}
                    </Badge>
                    <Badge tone={statusTone(store.serviceStatus)}>
                      {store.serviceStatus.replaceAll("_", " ")}
                    </Badge>
                    <Badge tone={store.publishedAt ? "success" : "neutral"}>
                      {store.publishedAt
                        ? isBn
                          ? `প্রকাশিত v${store.publishedVersion ?? 1}`
                          : `Published v${store.publishedVersion ?? 1}`
                        : isBn
                          ? "অপ্রকাশিত"
                          : "Unpublished"}
                    </Badge>
                  </div>
                </div>

                <div className="platform-store-meta">
                  <span>
                    <Icon name="store" /> {store.businessType}
                  </span>
                  <span>
                    <Icon name="mapPin" />
                    {store.address || (isBn ? "ঠিকানা নেই" : "No address")}
                  </span>
                  <span>
                    <Icon name="calendar" />
                    {new Date(store.createdAt).toLocaleDateString(
                      isBn ? "bn-BD" : "en-US",
                    )}
                  </span>
                </div>

                <div className="platform-store-controls">
                  <SearchableSelect
                    label={isBn ? "পর্যালোচনা অবস্থা" : "Review status"}
                    onChange={(value) =>
                      setDrafts((current) => ({
                        ...current,
                        [store.id]: {
                          ...draft,
                          reviewStatus: value as ReviewStatus,
                        },
                      }))
                    }
                    options={REVIEW_OPTIONS.map((option) => ({
                      value: option,
                      label: option.replaceAll("_", " "),
                    }))}
                    value={draft.reviewStatus}
                  />
                  <SearchableSelect
                    label={isBn ? "সেবা অবস্থা" : "Service status"}
                    onChange={(value) =>
                      setDrafts((current) => ({
                        ...current,
                        [store.id]: {
                          ...draft,
                          serviceStatus: value as ServiceStatus,
                        },
                      }))
                    }
                    options={SERVICE_OPTIONS.map((option) => ({
                      value: option,
                      label: option.replaceAll("_", " "),
                    }))}
                    value={draft.serviceStatus}
                  />
                  <div className="field">
                    <label htmlFor={`reason-${store.id}`}>
                      {isBn ? "কারণ (বাধ্যতামূলক)" : "Reason (required)"}
                    </label>
                    <input
                      disabled={isSaving}
                      id={`reason-${store.id}`}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [store.id]: { ...draft, reason: event.target.value },
                        }))
                      }
                      placeholder={
                        isBn
                          ? "যেমন: নথি যাচাই সম্পন্ন"
                          : "e.g., Store details verified"
                      }
                      value={draft.reason}
                    />
                  </div>
                  <Button
                    busy={isSaving}
                    icon="save"
                    onClick={() => void saveStore(store)}
                  >
                    {isBn ? "সংরক্ষণ" : "Save"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
