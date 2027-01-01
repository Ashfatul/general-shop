"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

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

export function PlatformStoreManager() {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [stores, setStores] = useState<PlatformStore[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<
    Record<
      string,
      { reviewStatus: ReviewStatus; serviceStatus: ServiceStatus; reason: string }
    >
  >({});

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/platform/stores", {
          cache: "no-store",
          signal: controller.signal,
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
        setDrafts(
          Object.fromEntries(
            list.map((store) => [
              store.id,
              {
                reviewStatus: store.reviewStatus,
                serviceStatus: store.serviceStatus,
                reason: "",
              },
            ]),
          ),
        );
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn
              ? "স্টোরের তালিকা লোড করা যায়নি।"
              : "Could not load stores.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [isBn]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const search = query.trim();
      const url = search
        ? `/api/v1/platform/stores?q=${encodeURIComponent(search)}`
        : "/api/v1/platform/stores";
      const response = await fetch(url, { cache: "no-store" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setError(
          result.error?.message ??
            (isBn ? "অনুসন্ধান ব্যর্থ হয়েছে।" : "Search failed."),
        );
        return;
      }
      const list = result.stores ?? [];
      setStores(list);
      setDrafts(
        Object.fromEntries(
          list.map((store) => [
            store.id,
            {
              reviewStatus: store.reviewStatus,
              serviceStatus: store.serviceStatus,
              reason: "",
            },
          ]),
        ),
      );
    } catch {
      setError(isBn ? "অনুসন্ধান ব্যর্থ হয়েছে।" : "Search failed.");
    } finally {
      setLoading(false);
    }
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
      setDrafts((current) => ({
        ...current,
        [updated.id]: {
          reviewStatus: updated.reviewStatus,
          serviceStatus: updated.serviceStatus,
          reason: "",
        },
      }));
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

  return (
    <section className="page-stack">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{isBn ? "প্ল্যাটফর্ম স্টোর ব্যবস্থাপনা" : "Platform Store Management"}</h2>
            <p>
              {isBn
                ? "সুপার অ্যাডমিন হিসেবে স্টোর পর্যালোচনা, অনুমোদন, সক্রিয় বা স্থগিত করুন।"
                : "Review, approve, activate, or suspend stores as a platform super admin."}
            </p>
          </div>
          <Link className="btn-secondary" href="/platform/permissions">
            {isBn ? "গ্লোবাল পারমিশন" : "Global permissions"}
          </Link>
        </div>

        <form onSubmit={handleSearch} className="inline-form" style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              isBn
                ? "স্টোরের নাম বা স্লাগ দিয়ে খুঁজুন"
                : "Search by store name or slug"
            }
            aria-label={isBn ? "স্টোর খুঁজুন" : "Search stores"}
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn-secondary" disabled={loading}>
            {isBn ? "খুঁজুন" : "Search"}
          </button>
        </form>

        {error ? (
          <p role="alert" className="form-error" style={{ marginTop: "1rem" }}>
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="form-success" style={{ marginTop: "1rem" }}>
            {notice}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="panel">
          <p>{isBn ? "স্টোরের তালিকা লোড হচ্ছে..." : "Loading stores..."}</p>
        </div>
      ) : stores.length === 0 ? (
        <div className="panel">
          <p>{isBn ? "কোনো স্টোর পাওয়া যায়নি।" : "No stores found."}</p>
        </div>
      ) : (
        <div className="page-stack">
          {stores.map((store) => {
            const draft = drafts[store.id] ?? {
              reviewStatus: store.reviewStatus,
              serviceStatus: store.serviceStatus,
              reason: "",
            };
            const isSaving = savingId === store.id;

            return (
              <div className="panel" key={store.id}>
                <div className="panel-head">
                  <div>
                    <h3>{store.name}</h3>
                    <p>
                      <code>{store.slug}</code> · {store.ownerEmail} · {store.businessType}
                    </p>
                    <p>
                      {store.address || (isBn ? "ঠিকানা নেই" : "No address")} ·{" "}
                      {store.publishedAt
                        ? isBn
                          ? `প্রকাশিত (v${store.publishedVersion ?? 1})`
                          : `Published (v${store.publishedVersion ?? 1})`
                        : isBn
                          ? "অপ্রকাশিত"
                          : "Unpublished"}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "0.75rem",
                    marginTop: "1rem",
                    alignItems: "end",
                  }}
                >
                  <label className="field">
                    <span>{isBn ? "পর্যালোচনা অবস্থা" : "Review status"}</span>
                    <select
                      value={draft.reviewStatus}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [store.id]: {
                            ...draft,
                            reviewStatus: event.target.value as ReviewStatus,
                          },
                        }))
                      }
                      disabled={isSaving}
                    >
                      {REVIEW_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span>{isBn ? "সেবা অবস্থা" : "Service status"}</span>
                    <select
                      value={draft.serviceStatus}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [store.id]: {
                            ...draft,
                            serviceStatus: event.target.value as ServiceStatus,
                          },
                        }))
                      }
                      disabled={isSaving}
                    >
                      {SERVICE_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span>{isBn ? "কারণ (বাধ্যতামূলক)" : "Reason (required)"}</span>
                    <input
                      type="text"
                      value={draft.reason}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [store.id]: {
                            ...draft,
                            reason: event.target.value,
                          },
                        }))
                      }
                      placeholder={
                        isBn
                          ? "যেমন: নথি যাচাই সম্পন্ন"
                          : "e.g., Store details verified"
                      }
                      disabled={isSaving}
                    />
                  </label>

                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isSaving}
                    onClick={() => void saveStore(store)}
                  >
                    {isSaving
                      ? isBn
                        ? "সংরক্ষণ হচ্ছে..."
                        : "Saving..."
                      : isBn
                        ? "সংরক্ষণ করুন"
                        : "Save status"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
