"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Icon, type IconName } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import { SecuritySettings } from "@/components/security-settings";
import { ShopDomainManager } from "@/components/shop-domain-manager";
import { ShopRoleEditor } from "@/components/shop-role-editor";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SearchableSelect,
  SkeletonForm,
} from "@/components/ui";
import { useActiveShopId, useWorkspace } from "@/components/workspace-provider";

type ShopOption = { id: string; name: string };

type PaymentMethodKey =
  | "CASH"
  | "MFS_MANUAL"
  | "BANK_TRANSFER_MANUAL"
  | "CARD_EXTERNAL"
  | "OTHER";

type PaymentSettings = {
  methods: Record<PaymentMethodKey, boolean>;
  instructions: string;
};

type ShopSettings = {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  description: string;
  contactPhone: string;
  timezone: string;
  defaultLocale: "bn" | "en";
  currency: string;
  defaultTaxRateBps: number;
  useSystemTax: boolean;
  paymentSettings: PaymentSettings;
  reviewStatus: string;
  serviceStatus: string;
  address: string;
  systemDefaults: {
    systemName: string;
    description: string;
    currency: string;
    defaultTaxRateBps: number;
    timezone: string;
    defaultLocale: string;
    paymentSettings: PaymentSettings;
  };
};

type SystemSettings = {
  systemName: string;
  description: string;
  currency: string;
  defaultTaxRateBps: number;
  timezone: string;
  defaultLocale: string;
  supportEmail: string;
  supportPhone: string;
  paymentSettings: PaymentSettings;
  updatedAt?: string;
};

type TabId =
  | "store"
  | "payment"
  | "profile"
  | "security"
  | "roles"
  | "domain"
  | "system"
  | "database";

const PAYMENT_METHODS: {
  key: PaymentMethodKey;
  en: string;
  bn: string;
  hintEn: string;
  hintBn: string;
}[] = [
  {
    key: "CASH",
    en: "Cash",
    bn: "নগদ",
    hintEn: "Counter cash payments at the point of sale.",
    hintBn: "পয়েন্ট অফ সেলে নগদ পেমেন্ট।",
  },
  {
    key: "MFS_MANUAL",
    en: "Mobile banking",
    bn: "মোবাইল ব্যাংকিং",
    hintEn: "bKash, Nagad, Rocket and similar mobile wallets.",
    hintBn: "বিকাশ, নগদ, রকেট ও মোবাইল ওয়ালেট।",
  },
  {
    key: "BANK_TRANSFER_MANUAL",
    en: "Bank transfer",
    bn: "ব্যাংক ট্রান্সফার",
    hintEn: "Manual bank deposits and transfers.",
    hintBn: "ম্যানুয়াল ব্যাংক জমা ও ট্রান্সফার।",
  },
  {
    key: "CARD_EXTERNAL",
    en: "Card terminal",
    bn: "কার্ড টার্মিনাল",
    hintEn: "External POS card machines.",
    hintBn: "বাহ্যিক কার্ড মেশিন।",
  },
  {
    key: "OTHER",
    en: "Other",
    bn: "অন্যান্য",
    hintEn: "Any other manual tender method.",
    hintBn: "অন্য যেকোনো ম্যানুয়াল পদ্ধতি।",
  },
];

const DEFAULT_PAYMENT: PaymentSettings = {
  methods: {
    CASH: true,
    MFS_MANUAL: true,
    BANK_TRANSFER_MANUAL: true,
    CARD_EXTERNAL: true,
    OTHER: false,
  },
  instructions: "",
};

const TABS: {
  id: TabId;
  en: string;
  bn: string;
  icon: IconName;
  superAdminOnly?: boolean;
}[] = [
  { id: "store", en: "Store", bn: "স্টোর", icon: "store" },
  { id: "payment", en: "Payment", bn: "পেমেন্ট", icon: "wallet" },
  { id: "profile", en: "Profile", bn: "প্রোফাইল", icon: "user" },
  { id: "security", en: "Security", bn: "সিকিউরিটি", icon: "shield" },
  { id: "roles", en: "Roles", bn: "রোল", icon: "staff" },
  { id: "domain", en: "Domain & Storefront", bn: "ডোমেইন ও স্টোরফ্রন্ট", icon: "storefront" },
  { id: "system", en: "System", bn: "সিস্টেম", icon: "settings", superAdminOnly: true },
  { id: "database", en: "Database", bn: "ডাটাবেস", icon: "database", superAdminOnly: true },
];

function isTabId(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function ShopSettingsManager({ shops }: { shops: ShopOption[] }) {
  const { locale, setLocale } = useLocale();
  const isBn = locale === "bn";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { account, refresh } = useWorkspace();
  const [shopId, selectShop] = useActiveShopId(shops);
  const isSuperAdmin = Boolean(account?.platformRoles.includes("SUPER_ADMIN"));
  const ownedShops = useMemo(
    () =>
      (account?.stores ?? [])
        .filter((store) => store.role === "Owner")
        .map((store) => ({ id: store.id, name: store.name })),
    [account?.stores],
  );

  const requestedTab = searchParams.get("tab");
  const [tab, setTab] = useState<TabId>(
    isTabId(requestedTab) ? requestedTab : "store",
  );

  useEffect(() => {
    if (isTabId(requestedTab) && requestedTab !== tab) {
      setTab(requestedTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTab]);

  useEffect(() => {
    const current = TABS.find((entry) => entry.id === tab);
    if (current?.superAdminOnly && !isSuperAdmin) {
      setTab("store");
    }
  }, [tab, isSuperAdmin]);

  function changeTab(next: TabId) {
    setTab(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/settings?tab=${next}`);
    }
  }

  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(Boolean(shopId));
  const [settingsError, setSettingsError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTabNotice, setActiveTabNotice] = useState("");

  const loadSettings = useCallback(async () => {
    if (!shopId) {
      setLoadingSettings(false);
      return;
    }
    setLoadingSettings(true);
    setSettingsError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/settings`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        settings?: ShopSettings;
        error?: { message?: string };
      };
      if (!response.ok || !result.settings) {
        setSettingsError(
          result.error?.message ??
            (isBn ? "সেটিংস লোড করা যায়নি।" : "Could not load settings."),
        );
        return;
      }
      setSettings(result.settings);
    } catch {
      setSettingsError(
        isBn ? "সেটিংস লোড করা যায়নি।" : "Could not load settings.",
      );
    } finally {
      setLoadingSettings(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  // Store form
  const [storeForm, setStoreForm] = useState({
    name: "",
    businessType: "",
    description: "",
    contactPhone: "",
    address: "",
    timezone: "Asia/Dhaka",
    defaultLocale: "en" as "bn" | "en",
    currency: "BDT",
    taxPercent: "0",
    useSystemTax: true,
  });
  const [savingStore, setSavingStore] = useState(false);
  const [storeError, setStoreError] = useState("");

  useEffect(() => {
    if (!settings) return;
    setStoreForm({
      name: settings.name,
      businessType: settings.businessType ?? "",
      description: settings.description ?? "",
      contactPhone: settings.contactPhone ?? "",
      address: settings.address ?? "",
      timezone: settings.timezone,
      defaultLocale: settings.defaultLocale,
      currency: settings.currency,
      taxPercent: (
        (settings.useSystemTax
          ? settings.systemDefaults.defaultTaxRateBps
          : settings.defaultTaxRateBps) / 100
      ).toFixed(2),
      useSystemTax: settings.useSystemTax,
    });
  }, [settings]);

  // Payment form
  const [paymentForm, setPaymentForm] = useState<PaymentSettings>(DEFAULT_PAYMENT);
  const [currencyForm, setCurrencyForm] = useState("BDT");
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  useEffect(() => {
    if (!settings) return;
    setPaymentForm({
      methods: { ...DEFAULT_PAYMENT.methods, ...settings.paymentSettings.methods },
      instructions: settings.paymentSettings.instructions ?? "",
    });
    setCurrencyForm(settings.currency);
  }, [settings]);

  async function patchSettings(
    body: Record<string, unknown>,
    kind: "store" | "payment",
  ) {
    if (!shopId) return;
    if (kind === "store") {
      setSavingStore(true);
      setStoreError("");
    } else {
      setSavingPayment(true);
      setPaymentError("");
    }
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/settings`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as {
        settings?: ShopSettings;
        error?: {
          message?: string;
          fieldErrors?: { field: string; message: string }[];
        };
      };
      if (!response.ok || !result.settings) {
        const message =
          result.error?.fieldErrors?.[0]?.message ??
          result.error?.message ??
          (isBn ? "সেটিংস সংরক্ষণ করা যায়নি।" : "Could not save settings.");
        if (kind === "store") setStoreError(message);
        else setPaymentError(message);
        return;
      }
      setSettings(result.settings);
      setNotice(isBn ? "সেটিংস সংরক্ষণ হয়েছে।" : "Settings saved.");
      await refresh();
    } catch {
      const message = isBn
        ? "সেটিংস সংরক্ষণ করা যায়নি।"
        : "Could not save settings.";
      if (kind === "store") setStoreError(message);
      else setPaymentError(message);
    } finally {
      if (kind === "store") setSavingStore(false);
      else setSavingPayment(false);
    }
  }

  async function saveStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const taxPercent = Number(storeForm.taxPercent);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      setStoreError(isBn ? "ট্যাক্স ০–১০০% এর মধ্যে দিন।" : "Tax must be between 0 and 100%.");
      return;
    }
    await patchSettings(
      {
        name: storeForm.name.trim(),
        businessType: storeForm.businessType.trim(),
        description: storeForm.description.trim(),
        contactPhone: storeForm.contactPhone.trim(),
        address: storeForm.address.trim(),
        timezone: storeForm.timezone.trim(),
        defaultLocale: storeForm.defaultLocale,
        currency: storeForm.currency.trim().toUpperCase(),
        defaultTaxRateBps: Math.round(taxPercent * 100),
        useSystemTax: storeForm.useSystemTax,
      },
      "store",
    );
  }

  async function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Object.values(paymentForm.methods).some(Boolean)) {
      setPaymentError(
        isBn ? "কমপক্ষে একটি পেমেন্ট পদ্ধতি চালু রাখুন।" : "Keep at least one payment method enabled.",
      );
      return;
    }
    await patchSettings(
      {
        currency: currencyForm.trim().toUpperCase(),
        paymentSettings: {
          methods: paymentForm.methods,
          instructions: paymentForm.instructions.trim(),
        },
      },
      "payment",
    );
  }

  // Profile form
  const [profileForm, setProfileForm] = useState({
    name: account?.name ?? "",
    phone: account?.phone ?? "",
    locale: (account?.locale as "en" | "bn" | undefined) ?? locale,
  });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");

  useEffect(() => {
    if (profileLoaded) return;
    const controller = new AbortController();
    void fetch("/api/v1/me", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const result = (await response.json()) as {
          user?: { name?: string | null; phone?: string | null; locale?: string };
        };
        if (controller.signal.aborted) return;
        setProfileForm({
          name: result.user?.name ?? account?.name ?? "",
          phone: result.user?.phone ?? account?.phone ?? "",
          locale: result.user?.locale === "bn" ? "bn" : "en",
        });
        setProfileLoaded(true);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [account?.name, account?.phone, profileLoaded]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileError("");
    setProfileNotice("");
    try {
      const response = await fetch("/api/v1/me", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profileForm.name.trim(),
          phone: profileForm.phone.trim(),
          locale: profileForm.locale,
        }),
      });
      const result = (await response.json()) as {
        error?: {
          message?: string;
          fieldErrors?: { message: string }[];
        };
      };
      if (!response.ok) {
        setProfileError(
          result.error?.fieldErrors?.[0]?.message ??
            result.error?.message ??
            (isBn ? "প্রোফাইল সংরক্ষণ করা যায়নি।" : "Could not save profile."),
        );
        return;
      }
      setLocale(profileForm.locale);
      await refresh();
      setProfileNotice(isBn ? "প্রোফাইল হালনাগাদ হয়েছে।" : "Profile updated.");
    } catch {
      setProfileError(isBn ? "প্রোফাইল সংরক্ষণ করা যায়নি।" : "Could not save profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  // System settings (super admin)
  const [system, setSystem] = useState<SystemSettings | null>(null);
  const [systemForm, setSystemForm] = useState({
    systemName: "",
    description: "",
    currency: "BDT",
    taxPercent: "0",
    timezone: "Asia/Dhaka",
    defaultLocale: "en" as "en" | "bn",
    supportEmail: "",
    supportPhone: "",
    methods: { ...DEFAULT_PAYMENT.methods } as Record<PaymentMethodKey, boolean>,
    instructions: "",
  });
  const [loadingSystem, setLoadingSystem] = useState(false);
  const [savingSystem, setSavingSystem] = useState(false);
  const [systemError, setSystemError] = useState("");
  const [systemNotice, setSystemNotice] = useState("");

  useEffect(() => {
    if (!isSuperAdmin || (tab !== "system" && tab !== "database")) return;
    if (system || loadingSystem) return;
    setLoadingSystem(true);
    setSystemError("");
    void fetch("/api/v1/system/settings", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        const result = (await response.json()) as {
          settings?: SystemSettings;
          error?: { message?: string };
        };
        if (!response.ok || !result.settings) {
          setSystemError(
            result.error?.message ??
              (isBn ? "সিস্টেম সেটিংস লোড করা যায়নি।" : "Could not load system settings."),
          );
          return;
        }
        setSystem(result.settings);
        setSystemForm({
          systemName: result.settings.systemName,
          description: result.settings.description,
          currency: result.settings.currency,
          taxPercent: (result.settings.defaultTaxRateBps / 100).toFixed(2),
          timezone: result.settings.timezone,
          defaultLocale: result.settings.defaultLocale === "bn" ? "bn" : "en",
          supportEmail: result.settings.supportEmail,
          supportPhone: result.settings.supportPhone,
          methods: {
            ...DEFAULT_PAYMENT.methods,
            ...result.settings.paymentSettings.methods,
          },
          instructions: result.settings.paymentSettings.instructions,
        });
      })
      .catch(() => {
        setSystemError(
          isBn ? "সিস্টেম সেটিংস লোড করা যায়নি।" : "Could not load system settings.",
        );
      })
      .finally(() => setLoadingSystem(false));
  }, [isSuperAdmin, tab, system, loadingSystem, isBn]);

  async function saveSystem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const taxPercent = Number(systemForm.taxPercent);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      setSystemError(isBn ? "ট্যাক্স ০–১০০% এর মধ্যে দিন।" : "Tax must be between 0 and 100%.");
      return;
    }
    setSavingSystem(true);
    setSystemError("");
    setSystemNotice("");
    try {
      const response = await fetch("/api/v1/system/settings", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemName: systemForm.systemName.trim(),
          description: systemForm.description.trim(),
          currency: systemForm.currency.trim().toUpperCase(),
          defaultTaxRateBps: Math.round(taxPercent * 100),
          timezone: systemForm.timezone.trim(),
          defaultLocale: systemForm.defaultLocale,
          supportEmail: systemForm.supportEmail.trim(),
          supportPhone: systemForm.supportPhone.trim(),
          paymentSettings: {
            methods: systemForm.methods,
            instructions: systemForm.instructions.trim(),
          },
        }),
      });
      const result = (await response.json()) as {
        settings?: SystemSettings;
        error?: { message?: string };
      };
      if (!response.ok || !result.settings) {
        setSystemError(
          result.error?.message ??
            (isBn ? "সিস্টেম সেটিংস সংরক্ষণ করা যায়নি।" : "Could not save system settings."),
        );
        return;
      }
      setSystem(result.settings);
      setSystemNotice(isBn ? "সিস্টেম সেটিংস সংরক্ষণ হয়েছে।" : "System settings saved.");
      await loadSettings();
    } catch {
      setSystemError(isBn ? "সিস্টেম সেটিংস সংরক্ষণ করা যায়নি।" : "Could not save system settings.");
    } finally {
      setSavingSystem(false);
    }
  }

  // Database backup
  const [dbBusy, setDbBusy] = useState<"" | "import" | "clear">("");
  const [dbError, setDbError] = useState("");
  const [dbNotice, setDbNotice] = useState("");
  const dbFileRef = useRef<HTMLInputElement | null>(null);

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setDbBusy("import");
    setDbError("");
    setDbNotice("");
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setDbError(isBn ? "ফাইলটি বৈধ JSON নয়।" : "The file is not valid JSON.");
        return;
      }
      const response = await fetch("/api/v1/system/database", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const result = (await response.json()) as {
        imported?: boolean;
        counts?: Record<string, number>;
        error?: { message?: string };
      };
      if (!response.ok || !result.imported) {
        setDbError(
          result.error?.message ??
            (isBn ? "ব্যাকআপ আমদানি করা যায়নি।" : "Could not import backup."),
        );
        return;
      }
      const total = Object.values(result.counts ?? {}).reduce((sum, count) => sum + count, 0);
      setDbNotice(
        isBn
          ? `ব্যাকআপ সফলভাবে আমদানি হয়েছে · ${total} রেকর্ড।`
          : `Backup imported successfully · ${total} records.`,
      );
      await refresh();
    } catch {
      setDbError(isBn ? "ব্যাকআপ আমদানি করা যায়নি।" : "Could not import backup.");
    } finally {
      setDbBusy("");
    }
  }

  async function clearDatabase() {
    if (
      !window.confirm(
        isBn
          ? "সব ডেটা মুছে ফেলবেন? এটি ফিরিয়ে আনা যাবে না এবং সিস্টেম সেটআপে ফিরে যাবে।"
          : "Clear the entire database? This cannot be undone and returns the app to first-run setup.",
      )
    ) {
      return;
    }
    setDbBusy("clear");
    setDbError("");
    setDbNotice("");
    try {
      const response = await fetch("/api/v1/system/database", {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        cleared?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !result.cleared) {
        setDbError(
          result.error?.message ??
            (isBn ? "ডাটাবেস পরিষ্কার করা যায়নি।" : "Could not clear database."),
        );
        return;
      }
      router.push("/setup");
      router.refresh();
    } catch {
      setDbError(isBn ? "ডাটাবেস পরিষ্কার করা যায়নি।" : "Could not clear database.");
    } finally {
      setDbBusy("");
    }
  }

  const visibleTabs = TABS.filter((entry) => !entry.superAdminOnly || isSuperAdmin);

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "সেটিংস" : "Settings"}
        title={isBn ? "সেটিংস" : "Settings"}
        subtitle={
          isBn
            ? "স্টোর, পেমেন্ট, প্রোফাইল, সিকিউরিটি, রোল ও সিস্টেম—সব এক জায়গায় পরিচালনা করুন।"
            : "Manage your store, payments, profile, security, roles, and system—all in one place."
        }
        actions={
          <>
            {shops.length > 1 ? (
              <SearchableSelect
                onChange={selectShop}
                options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
                value={shopId}
              />
            ) : null}
            <Link className="secondary-button" href="/storefront">
              <Icon className="button-icon" name="storefront" />
              <span>{isBn ? "স্টোরফ্রন্ট পেইজ" : "Storefront page"}</span>
            </Link>
          </>
        }
      />

      <div className="settings-shell">
        <nav aria-label={isBn ? "সেটিংস ট্যাব" : "Settings tabs"} className="settings-tabs" role="tablist">
          {visibleTabs.map((entry) => (
            <button
              aria-selected={tab === entry.id}
              className={`settings-tab${tab === entry.id ? " is-active" : ""}`}
              key={entry.id}
              onClick={() => {
                changeTab(entry.id);
                setNotice("");
                setActiveTabNotice("");
              }}
              role="tab"
              type="button"
            >
              <Icon name={entry.icon} />
              <span>{isBn ? entry.bn : entry.en}</span>
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {notice ? <InlineNotice>{notice}</InlineNotice> : null}
          {activeTabNotice ? <InlineNotice kind="info">{activeTabNotice}</InlineNotice> : null}

          {tab === "store" ? (
            shops.length === 0 ? (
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
            ) : loadingSettings && !settings ? (
              <div className="panel">
                <SkeletonForm rows={7} />
              </div>
            ) : settings ? (
              <form className="panel settings-form" onSubmit={saveStore}>
                <div className="settings-panel-head">
                  <div>
                    <h3>{isBn ? "স্টোর তথ্য" : "Store details"}</h3>
                    <p>
                      {isBn
                        ? "স্টোরের পরিচয়, ঠিকানা, মুদ্রা ও ডিফল্ট ট্যাক্স নির্ধারণ করুন।"
                        : "Set store identity, address, currency, and default tax."}
                    </p>
                  </div>
                  <div className="badge-row">
                    <Badge tone={settings.reviewStatus === "APPROVED" ? "success" : "warning"}>
                      {settings.reviewStatus}
                    </Badge>
                    <Badge tone={settings.serviceStatus === "ACTIVE" ? "success" : "neutral"}>
                      {settings.serviceStatus}
                    </Badge>
                  </div>
                </div>
                <div className="store-slug-row">
                  <span>{isBn ? "স্টোর স্লাগ" : "Store slug"}</span>
                  <code>{settings.slug}</code>
                </div>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="store-name">{isBn ? "স্টোরের নাম" : "Store name"}</label>
                    <input
                      id="store-name"
                      maxLength={100}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, name: event.target.value })
                      }
                      required
                      value={storeForm.name}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="store-business-type">
                      {isBn ? "ব্যবসার ধরন" : "Business type"}
                    </label>
                    <input
                      id="store-business-type"
                      maxLength={80}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, businessType: event.target.value })
                      }
                      required
                      value={storeForm.businessType}
                    />
                  </div>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="store-description">
                      {isBn ? "বিবরণ" : "Description"}
                    </label>
                    <textarea
                      id="store-description"
                      maxLength={600}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, description: event.target.value })
                      }
                      rows={3}
                      value={storeForm.description}
                    />
                    <span className="field-help">
                      {isBn
                        ? "স্টোরফ্রন্ট ও ডিরেক্টরিতে দেখানো সংক্ষিপ্ত বিবরণ।"
                        : "Short description shown on the storefront and directory."}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor="store-phone">
                      {isBn ? "যোগাযোগের মোবাইল" : "Contact phone"}
                    </label>
                    <input
                      id="store-phone"
                      inputMode="tel"
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, contactPhone: event.target.value })
                      }
                      placeholder="01XXXXXXXXX"
                      value={storeForm.contactPhone}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="store-address">{isBn ? "ঠিকানা" : "Address"}</label>
                    <input
                      id="store-address"
                      maxLength={300}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, address: event.target.value })
                      }
                      required
                      value={storeForm.address}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="store-currency">{isBn ? "মুদ্রা" : "Currency"}</label>
                    <input
                      id="store-currency"
                      maxLength={3}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, currency: event.target.value })
                      }
                      placeholder="BDT"
                      required
                      value={storeForm.currency}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="store-timezone">{isBn ? "টাইমজোন" : "Timezone"}</label>
                    <input
                      id="store-timezone"
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, timezone: event.target.value })
                      }
                      placeholder="Asia/Dhaka"
                      required
                      value={storeForm.timezone}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="store-locale">{isBn ? "ডিফল্ট ভাষা" : "Default language"}</label>
                    <select
                      id="store-locale"
                      onChange={(event) =>
                        setStoreForm({
                          ...storeForm,
                          defaultLocale: event.target.value as "bn" | "en",
                        })
                      }
                      value={storeForm.defaultLocale}
                    >
                      <option value="bn">বাংলা (bn)</option>
                      <option value="en">English (en)</option>
                    </select>
                  </div>
                </div>

                <div className="settings-section">
                  <div className="settings-section-head">
                    <div>
                      <h4>{isBn ? "ডিফল্ট ট্যাক্স" : "Default tax"}</h4>
                      <p>
                        {isBn
                          ? "সিস্টেমের ডিফল্ট ট্যাক্স ব্যবহার করুন বা এই স্টোরের জন্য আলাদা হার নির্ধারণ করুন।"
                          : "Use the system default tax or override it for this store."}
                      </p>
                    </div>
                  </div>
                  <label className="toggle-row">
                    <input
                      checked={storeForm.useSystemTax}
                      onChange={(event) => {
                        const useSystemTax = event.target.checked;
                        setStoreForm({
                          ...storeForm,
                          useSystemTax,
                          taxPercent: useSystemTax
                            ? (settings.systemDefaults.defaultTaxRateBps / 100).toFixed(2)
                            : storeForm.taxPercent,
                        });
                      }}
                      type="checkbox"
                    />
                    <span>
                      {isBn
                        ? `সিস্টেম ডিফল্ট ব্যবহার করুন (${(settings.systemDefaults.defaultTaxRateBps / 100).toFixed(2)}%)`
                        : `Use system default (${(settings.systemDefaults.defaultTaxRateBps / 100).toFixed(2)}%)`}
                    </span>
                  </label>
                  <div className="field" style={{ maxWidth: 260 }}>
                    <label htmlFor="store-tax">
                      {isBn ? "স্টোর ট্যাক্স হার (%)" : "Store tax rate (%)"}
                    </label>
                    <input
                      disabled={storeForm.useSystemTax}
                      id="store-tax"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      onChange={(event) =>
                        setStoreForm({ ...storeForm, taxPercent: event.target.value })
                      }
                      step="0.01"
                      type="number"
                      value={storeForm.taxPercent}
                    />
                    <span className="field-help">
                      {storeForm.useSystemTax
                        ? isBn
                          ? "সিস্টেম সেটিংস থেকে নিয়ন্ত্রিত"
                          : "Controlled from system settings"
                        : isBn
                          ? "শুধু এই স্টোরে প্রযোজ্য"
                          : "Applies to this store only"}
                    </span>
                  </div>
                </div>

                {storeError ? <InlineNotice kind="error">{storeError}</InlineNotice> : null}
                <div className="form-actions">
                  <Button busy={savingStore} icon="save" type="submit">
                    {isBn ? "স্টোর সেটিংস সংরক্ষণ" : "Save store settings"}
                  </Button>
                </div>
              </form>
            ) : settingsError ? (
              <div className="panel">
                <InlineNotice kind="error">{settingsError}</InlineNotice>
              </div>
            ) : null
          ) : null}

          {tab === "payment" ? (
            loadingSettings && !settings ? (
              <div className="panel">
                <SkeletonForm rows={5} />
              </div>
            ) : settings ? (
              <form className="panel settings-form" onSubmit={savePayment}>
                <div className="settings-panel-head">
                  <div>
                    <h3>{isBn ? "পেমেন্ট সেটিংস" : "Payment settings"}</h3>
                    <p>
                      {isBn
                        ? "কোন পেমেন্ট পদ্ধতি POS-এ সক্রিয় থাকবে এবং গ্রাহকদের জন্য নির্দেশনা নির্ধারণ করুন।"
                        : "Choose which payment methods are active at the POS and show customer instructions."}
                    </p>
                  </div>
                </div>
                <div className="field" style={{ maxWidth: 260 }}>
                  <label htmlFor="payment-currency">{isBn ? "মুদ্রা" : "Currency"}</label>
                  <input
                    id="payment-currency"
                    maxLength={3}
                    onChange={(event) => setCurrencyForm(event.target.value)}
                    placeholder="BDT"
                    required
                    value={currencyForm}
                  />
                </div>
                <div className="payment-method-toggle-grid">
                  {PAYMENT_METHODS.map((method) => {
                    const enabled = Boolean(paymentForm.methods[method.key]);
                    return (
                      <div className={`payment-method-card${enabled ? " is-enabled" : ""}`} key={method.key}>
                        <div>
                          <strong>{isBn ? method.bn : method.en}</strong>
                          <p>{isBn ? method.hintBn : method.hintEn}</p>
                        </div>
                        <button
                          aria-label={`${isBn ? "টগল" : "Toggle"} ${isBn ? method.bn : method.en}`}
                          aria-pressed={enabled}
                          className="toggle-switch"
                          onClick={() =>
                            setPaymentForm({
                              ...paymentForm,
                              methods: {
                                ...paymentForm.methods,
                                [method.key]: !enabled,
                              },
                            })
                          }
                          type="button"
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="field">
                  <label htmlFor="payment-instructions">
                    {isBn ? "পেমেন্ট নির্দেশনা" : "Payment instructions"}
                  </label>
                  <textarea
                    id="payment-instructions"
                    maxLength={1000}
                    onChange={(event) =>
                      setPaymentForm({ ...paymentForm, instructions: event.target.value })
                    }
                    placeholder={
                      isBn
                        ? "যেমন: বিকাশ: 01XXXXXXXXX (মার্চেন্ট)"
                        : "e.g. bKash: 01XXXXXXXXX (Merchant)"
                    }
                    rows={4}
                    value={paymentForm.instructions}
                  />
                  <span className="field-help">
                    {isBn
                      ? "রসিদ ও POS-এ দেখানো হবে।"
                      : "Shown on receipts and in the POS."}
                  </span>
                </div>
                {settingsError ? <InlineNotice kind="error">{settingsError}</InlineNotice> : null}
                {paymentError ? <InlineNotice kind="error">{paymentError}</InlineNotice> : null}
                <div className="form-actions">
                  <Button busy={savingPayment} icon="save" type="submit">
                    {isBn ? "পেমেন্ট সেটিংস সংরক্ষণ" : "Save payment settings"}
                  </Button>
                </div>
              </form>
            ) : null
          ) : null}

          {tab === "profile" ? (
            <form className="panel settings-form" onSubmit={saveProfile}>
              <div className="settings-panel-head">
                <div>
                  <h3>{isBn ? "প্রোফাইল" : "Profile"}</h3>
                  <p>
                    {isBn
                      ? "আপনার নাম, যোগাযোগের নম্বর ও ভাষা হালনাগাদ করুন।"
                      : "Update your display name, contact number, and language preference."}
                  </p>
                </div>
                <span className="profile-avatar-lg">
                  {(profileForm.name || account?.email || "U").slice(0, 2).toUpperCase()}
                </span>
              </div>
              <div className="field-grid">
                <div className="field">
                  <label htmlFor="profile-name">{isBn ? "পূর্ণ নাম" : "Full name"}</label>
                  <input
                    id="profile-name"
                    maxLength={100}
                    minLength={2}
                    onChange={(event) =>
                      setProfileForm({ ...profileForm, name: event.target.value })
                    }
                    required
                    value={profileForm.name}
                  />
                </div>
                <div className="field">
                  <label htmlFor="profile-email">{isBn ? "ইমেইল" : "Email"}</label>
                  <input
                    disabled
                    id="profile-email"
                    readOnly
                    value={account?.email ?? ""}
                  />
                  <span className="field-help">
                    {isBn
                      ? "ইমেইল পরিবর্তন করতে সহায়তার সাথে যোগাযোগ করুন।"
                      : "Contact support to change your sign-in email."}
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="profile-phone">{isBn ? "ফোন নম্বর" : "Phone number"}</label>
                  <input
                    id="profile-phone"
                    inputMode="tel"
                    onChange={(event) =>
                      setProfileForm({ ...profileForm, phone: event.target.value })
                    }
                    placeholder="01XXXXXXXXX"
                    value={profileForm.phone}
                  />
                </div>
                <div className="field">
                  <label htmlFor="profile-locale">{isBn ? "ভাষা" : "Language"}</label>
                  <select
                    id="profile-locale"
                    onChange={(event) =>
                      setProfileForm({
                        ...profileForm,
                        locale: event.target.value as "en" | "bn",
                      })
                    }
                    value={profileForm.locale}
                  >
                    <option value="en">English</option>
                    <option value="bn">বাংলা</option>
                  </select>
                </div>
              </div>
              <div className="profile-role-summary">
                <Badge tone={account?.hasTotp ? "success" : "neutral"}>
                  2FA {account?.hasTotp ? (isBn ? "সক্রিয়" : "On") : isBn ? "নিষ্ক্রিয়" : "Off"}
                </Badge>
                {account?.platformRoles.length ? (
                  <Badge tone="primary">{account.platformRoles.join(" · ")}</Badge>
                ) : null}
                {account?.stores.length ? (
                  <span>
                    {account.stores.length} {isBn ? "স্টোরে সক্রিয়" : "store membership(s)"}
                  </span>
                ) : null}
              </div>
              {profileError ? <InlineNotice kind="error">{profileError}</InlineNotice> : null}
              {profileNotice ? <InlineNotice>{profileNotice}</InlineNotice> : null}
              <div className="form-actions">
                <Button busy={savingProfile} icon="save" type="submit">
                  {isBn ? "প্রোফাইল সংরক্ষণ" : "Save profile"}
                </Button>
                <Link className="secondary-button" href="/settings?tab=security">
                  <Icon className="button-icon" name="shield" />
                  <span>{isBn ? "সিকিউরিটি সেটিংস" : "Security settings"}</span>
                </Link>
              </div>
            </form>
          ) : null}

          {tab === "security" ? (
            <SecuritySettings canChangePassword />
          ) : null}

          {tab === "roles" ? <ShopRoleEditor shops={ownedShops} /> : null}

          {tab === "domain" ? (
            <div className="panel settings-panel">
              <ShopDomainManager stores={shops} />
            </div>
          ) : null}

          {tab === "system" && isSuperAdmin ? (
            loadingSystem && !system ? (
              <div className="panel">
                <SkeletonForm rows={8} />
              </div>
            ) : (
              <form className="panel settings-form" onSubmit={saveSystem}>
                <div className="settings-panel-head">
                  <div>
                    <h3>{isBn ? "সিস্টেম সেটিংস" : "System settings"}</h3>
                    <p>
                      {isBn
                        ? "প্ল্যাটফর্মের নাম, বিবরণ, ডিফল্ট মুদ্রা, ট্যাক্স ও যোগাযোগের তথ্য পরিচালনা করুন।"
                        : "Control platform name, description, default currency, tax, and contact details."}
                    </p>
                  </div>
                  <Badge tone="primary">{isBn ? "সুপার অ্যাডমিন" : "Super admin"}</Badge>
                </div>
                {systemError ? <InlineNotice kind="error">{systemError}</InlineNotice> : null}
                {systemNotice ? <InlineNotice>{systemNotice}</InlineNotice> : null}
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="system-name">{isBn ? "সিস্টেমের নাম" : "System name"}</label>
                    <input
                      id="system-name"
                      maxLength={100}
                      minLength={2}
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, systemName: event.target.value })
                      }
                      required
                      value={systemForm.systemName}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="system-currency">{isBn ? "ডিফল্ট মুদ্রা" : "Default currency"}</label>
                    <input
                      id="system-currency"
                      maxLength={3}
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, currency: event.target.value })
                      }
                      required
                      value={systemForm.currency}
                    />
                  </div>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="system-description">{isBn ? "বিবরণ" : "Description"}</label>
                    <textarea
                      id="system-description"
                      maxLength={600}
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, description: event.target.value })
                      }
                      rows={3}
                      value={systemForm.description}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="system-tax">
                      {isBn ? "ডিফল্ট ট্যাক্স (%)" : "Default tax rate (%)"}
                    </label>
                    <input
                      id="system-tax"
                      inputMode="decimal"
                      max={100}
                      min={0}
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, taxPercent: event.target.value })
                      }
                      step="0.01"
                      type="number"
                      value={systemForm.taxPercent}
                    />
                    <span className="field-help">
                      {isBn
                        ? "যেসব স্টোর সিস্টেম ট্যাক্স ব্যবহার করে তাদের জন্য প্রযোজ্য।"
                        : "Applies to stores that use the system default tax."}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor="system-timezone">{isBn ? "টাইমজোন" : "Timezone"}</label>
                    <input
                      id="system-timezone"
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, timezone: event.target.value })
                      }
                      placeholder="Asia/Dhaka"
                      required
                      value={systemForm.timezone}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="system-locale">{isBn ? "ডিফল্ট ভাষা" : "Default language"}</label>
                    <select
                      id="system-locale"
                      onChange={(event) =>
                        setSystemForm({
                          ...systemForm,
                          defaultLocale: event.target.value as "en" | "bn",
                        })
                      }
                      value={systemForm.defaultLocale}
                    >
                      <option value="en">English (en)</option>
                      <option value="bn">বাংলা (bn)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="system-support-email">
                      {isBn ? "সাপোর্ট ইমেইল" : "Support email"}
                    </label>
                    <input
                      id="system-support-email"
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, supportEmail: event.target.value })
                      }
                      type="email"
                      value={systemForm.supportEmail}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="system-support-phone">
                      {isBn ? "সাপোর্ট ফোন" : "Support phone"}
                    </label>
                    <input
                      id="system-support-phone"
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, supportPhone: event.target.value })
                      }
                      value={systemForm.supportPhone}
                    />
                  </div>
                </div>
                <div className="settings-section">
                  <div className="settings-section-head">
                    <div>
                      <h4>{isBn ? "ডিফল্ট পেমেন্ট পদ্ধতি" : "Default payment methods"}</h4>
                      <p>
                        {isBn
                          ? "নতুন স্টোরের জন্য ডিফল্ট সক্রিয় পেমেন্ট পদ্ধতি।"
                          : "Default enabled payment methods for new stores."}
                      </p>
                    </div>
                  </div>
                  <div className="payment-method-toggle-grid is-compact">
                    {PAYMENT_METHODS.map((method) => {
                      const enabled = Boolean(systemForm.methods[method.key]);
                      return (
                        <div className={`payment-method-card${enabled ? " is-enabled" : ""}`} key={method.key}>
                          <strong>{isBn ? method.bn : method.en}</strong>
                          <button
                            aria-label={`${isBn ? "টগল" : "Toggle"} ${isBn ? method.bn : method.en}`}
                            aria-pressed={enabled}
                            className="toggle-switch"
                            onClick={() =>
                              setSystemForm({
                                ...systemForm,
                                methods: {
                                  ...systemForm.methods,
                                  [method.key]: !enabled,
                                },
                              })
                            }
                            type="button"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="field">
                    <label htmlFor="system-payment-instructions">
                      {isBn ? "ডিফল্ট পেমেন্ট নির্দেশনা" : "Default payment instructions"}
                    </label>
                    <textarea
                      id="system-payment-instructions"
                      maxLength={1000}
                      onChange={(event) =>
                        setSystemForm({ ...systemForm, instructions: event.target.value })
                      }
                      rows={3}
                      value={systemForm.instructions}
                    />
                  </div>
                </div>
                <div className="form-actions">
                  <Button busy={savingSystem} icon="save" type="submit">
                    {isBn ? "সিস্টেম সেটিংস সংরক্ষণ" : "Save system settings"}
                  </Button>
                </div>
              </form>
            )
          ) : null}

          {tab === "database" && isSuperAdmin ? (
            <div className="panel settings-form">
              <div className="settings-panel-head">
                <div>
                  <h3>{isBn ? "ডাটাবেস ব্যাকআপ" : "Database backup"}</h3>
                  <p>
                    {isBn
                      ? "সম্পূর্ণ ডাটাবেস JSON হিসেবে এক্সপোর্ট করুন, ব্যাকআপ আমদানি করুন বা সব ডেটা মুছে ফেলুন।"
                      : "Export the full database as JSON, restore a backup, or clear all data."}
                  </p>
                </div>
                <Badge tone="danger">{isBn ? "সতর্কতা" : "Danger zone"}</Badge>
              </div>
              {dbError ? <InlineNotice kind="error">{dbError}</InlineNotice> : null}
              {dbNotice ? <InlineNotice>{dbNotice}</InlineNotice> : null}
              <div className="database-actions-grid">
                <article className="database-card">
                  <span className="stat-icon is-primary">
                    <Icon name="download" />
                  </span>
                  <h4>{isBn ? "ব্যাকআপ এক্সপোর্ট" : "Export backup"}</h4>
                  <p>
                    {isBn
                      ? "সব টেবিলের ডেটা একটি JSON ফাইলে ডাউনলোড করুন।"
                      : "Download all tables as a single JSON backup file."}
                  </p>
                  <a className="secondary-button" download href="/api/v1/system/database">
                    <Icon className="button-icon" name="download" />
                    <span>{isBn ? "ব্যাকআপ ডাউনলোড" : "Download backup"}</span>
                  </a>
                </article>
                <article className="database-card">
                  <span className="stat-icon is-info">
                    <Icon name="upload" />
                  </span>
                  <h4>{isBn ? "ব্যাকআপ আমদানি" : "Import backup"}</h4>
                  <p>
                    {isBn
                      ? "পূর্বে এক্সপোর্ট করা JSON ফাইল থেকে ডাটাবেস পুনরুদ্ধার করুন। বর্তমান ডেটা প্রতিস্থাপিত হবে।"
                      : "Restore from a previously exported JSON file. Existing data will be replaced."}
                  </p>
                  <input
                    accept="application/json,.json"
                    hidden
                    onChange={(event) => void importBackup(event)}
                    ref={dbFileRef}
                    type="file"
                  />
                  <Button
                    busy={dbBusy === "import"}
                    icon="upload"
                    onClick={() => dbFileRef.current?.click()}
                    variant="secondary"
                  >
                    {isBn ? "ফাইল নির্বাচন" : "Choose backup file"}
                  </Button>
                </article>
                <article className="database-card is-danger">
                  <span className="stat-icon is-danger">
                    <Icon name="trash" />
                  </span>
                  <h4>{isBn ? "ডাটাবেস পরিষ্কার" : "Clear database"}</h4>
                  <p>
                    {isBn
                      ? "সব টেবিল খালি করুন এবং প্রথমবারের সেটআপ উইজার্ডে ফিরে যান।"
                      : "Truncate every table and return to the first-run setup wizard."}
                  </p>
                  <Button
                    busy={dbBusy === "clear"}
                    icon="trash"
                    onClick={() => void clearDatabase()}
                    variant="danger"
                  >
                    {isBn ? "সব ডেটা মুছুন" : "Clear all data"}
                  </Button>
                </article>
              </div>
              <p className="field-help">
                <span className="inline-icon-text">
                  <Icon name="database" />
                  {isBn
                    ? "সতর্কতা: আমদানি ও পরিষ্কার করার আগে সবসময় ব্যাকআপ ডাউনলোড করে রাখুন।"
                    : "Tip: always download a backup before importing or clearing data."}
                </span>
              </p>
            </div>
          ) : null}

          {!shops.length && tab !== "profile" && tab !== "security" && !isSuperAdmin ? (
            <div className="panel">
              <EmptyState
                icon="store"
                title={isBn ? "কোনো সক্রিয় স্টোর নেই" : "No active store yet"}
              />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
