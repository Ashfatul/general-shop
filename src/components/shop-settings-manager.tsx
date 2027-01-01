"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

type ShopOption = { id: string; name: string };

type ShopSettings = {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  contactPhone: string;
  timezone: string;
  defaultLocale: "bn" | "en";
  currency: string;
  reviewStatus: string;
  serviceStatus: string;
  address: string;
};

export function ShopSettingsManager({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(Boolean(shops[0]?.id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!shopId) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/settings`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as {
          settings?: ShopSettings;
          error?: { message?: string };
        };
        if (!response.ok || !result.settings) {
          setError(
            result.error?.message ??
              (isBn ? "সেটিংস লোড করা যায়নি।" : "Could not load settings."),
          );
          return;
        }
        setSettings(result.settings);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "সেটিংস লোড করা যায়নি।" : "Could not load settings.",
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
  }, [shopId, isBn]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/v1/shops/${shopId}/settings`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: settings.name,
          businessType: settings.businessType,
          contactPhone: settings.contactPhone,
          timezone: settings.timezone,
          defaultLocale: settings.defaultLocale,
          address: settings.address,
        }),
      });
      const result = (await response.json()) as {
        settings?: ShopSettings;
        error?: { message?: string };
      };
      if (!response.ok || !result.settings) {
        setError(
          result.error?.message ??
            (isBn ? "সেটিংস সংরক্ষণ করা যায়নি।" : "Could not save settings."),
        );
        return;
      }
      setSettings(result.settings);
      setNotice(isBn ? "সেটিংস সংরক্ষণ করা হয়েছে।" : "Settings saved.");
    } catch {
      setError(
        isBn ? "সেটিংস সংরক্ষণ করা যায়নি।" : "Could not save settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (shops.length === 0) {
    return (
      <section className="module-page">
        <h1>{isBn ? "স্টোর সেটিংস" : "Shop Settings"}</h1>
        <p>{isBn ? "কোনো সক্রিয় স্টোর নেই।" : "No active store yet."}</p>
        <Link className="primary-link" href="/onboarding">
          {isBn ? "স্টোর তৈরি করুন" : "Create store"}
        </Link>
      </section>
    );
  }

  return (
    <section className="page-stack">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{isBn ? "স্টোর সেটিংস" : "Shop Settings"}</h2>
            <p>
              {isBn
                ? "স্টোরের নাম, ঠিকানা, যোগাযোগ এবং ভাষা পরিচালনা করুন।"
                : "Manage store identity, address, contact, and defaults."}
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Link className="secondary-button" href="/settings/roles">
              {isBn ? "রোল ও পারমিশন" : "Roles & Permissions"}
            </Link>
            <Link className="secondary-button" href="/settings/security">
              {isBn ? "সিকিউরিটি" : "Security"}
            </Link>
          </div>
        </div>
        {shops.length > 1 ? (
          <select
            value={shopId}
            onChange={(event) => {
              setLoading(true);
              setError("");
              setNotice("");
              setShopId(event.target.value);
            }}
            aria-label={isBn ? "স্টোর নির্বাচন করুন" : "Select store"}
            style={{ marginTop: "1rem" }}
          >
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
        ) : null}
        {error ? (
          <p role="alert" className="form-error" style={{ marginTop: "1rem" }}>
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="auth-notice" style={{ marginTop: "1rem" }}>
            {notice}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="panel">
          <p>{isBn ? "লোড হচ্ছে..." : "Loading settings..."}</p>
        </div>
      ) : settings ? (
        <form className="panel" onSubmit={save} style={{ display: "grid", gap: "12px" }}>
          <p style={{ margin: 0, color: "var(--ink-soft)" }}>
            Slug: <code>{settings.slug}</code> · Review:{" "}
            <strong>{settings.reviewStatus}</strong> · Service:{" "}
            <strong>{settings.serviceStatus}</strong> · Currency:{" "}
            <strong>{settings.currency}</strong>
          </p>
          <label className="field">
            <span>{isBn ? "স্টোরের নাম" : "Store name"}</span>
            <input
              required
              value={settings.name}
              onChange={(e) => setSettings({ ...settings, name: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{isBn ? "ব্যবসার ধরন" : "Business type"}</span>
            <input
              required
              value={settings.businessType}
              onChange={(e) =>
                setSettings({ ...settings, businessType: e.target.value })
              }
            />
          </label>
          <label className="field">
            <span>{isBn ? "যোগাযোগের মোবাইল" : "Contact phone"}</span>
            <input
              value={settings.contactPhone}
              onChange={(e) =>
                setSettings({ ...settings, contactPhone: e.target.value })
              }
              placeholder="01XXXXXXXXX"
            />
          </label>
          <label className="field">
            <span>{isBn ? "ঠিকানা" : "Address"}</span>
            <input
              required
              value={settings.address}
              onChange={(e) =>
                setSettings({ ...settings, address: e.target.value })
              }
            />
          </label>
          <label className="field">
            <span>{isBn ? "টাইমজোন" : "Timezone"}</span>
            <input
              required
              value={settings.timezone}
              onChange={(e) =>
                setSettings({ ...settings, timezone: e.target.value })
              }
            />
          </label>
          <label className="field">
            <span>{isBn ? "ডিফল্ট ভাষা" : "Default locale"}</span>
            <select
              value={settings.defaultLocale}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  defaultLocale: e.target.value as "bn" | "en",
                })
              }
            >
              <option value="bn">বাংলা (bn)</option>
              <option value="en">English (en)</option>
            </select>
          </label>
          <div>
            <button className="primary-button" disabled={saving} type="submit">
              {saving
                ? isBn
                  ? "সংরক্ষণ হচ্ছে..."
                  : "Saving..."
                : isBn
                  ? "সেটিংস সংরক্ষণ করুন"
                  : "Save settings"}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
