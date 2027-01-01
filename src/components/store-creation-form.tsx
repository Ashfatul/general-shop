"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import type { Locale, MessageKey } from "@/i18n/messages";

type AccessState =
  | "checking"
  | "ready"
  | "anonymous"
  | "mfa-required"
  | "error";
type SlugStatus =
  | "idle"
  | "invalid"
  | "checking"
  | "available"
  | "taken"
  | "reserved"
  | "error";
const slugStatusMessages: Record<Exclude<SlugStatus, "idle">, MessageKey> = {
  invalid: "subdomainInvalid",
  checking: "subdomainChecking",
  available: "subdomainAvailable",
  taken: "subdomainTaken",
  reserved: "subdomainReserved",
  error: "subdomainCheckFailed",
};

function getSlugFormatStatus(value: string): "idle" | "invalid" | "checking" {
  const candidate = value.trim();
  if (!candidate) {
    return "idle";
  }
  if (
    candidate.length < 3 ||
    candidate.length > 40 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate)
  ) {
    return "invalid";
  }
  return "checking";
}

type StoreRecord = {
  id: string;
  name: string;
  slug: string;
  businessType: string | null;
  contactPhone: string | null;
  address: string;
  timezone: string;
  defaultLocale: Locale;
  reviewStatus: string;
  serviceStatus: string;
};

type ApiError = {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: { field: string; message: string }[];
  };
};

type StoreResponse = ApiError & {
  user?: { email?: string; hasTotp?: boolean };
  session?: { mfaVerifiedAt?: string | null };
  stores?: StoreRecord[];
  store?: StoreRecord;
};

export function StoreCreationForm() {
  const { locale, t } = useLocale();
  const [access, setAccess] = useState<AccessState>("checking");
  const [accountEmail, setAccountEmail] = useState("");
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugStatus, setSlugStatus] = useState<SlugStatus>("idle");
  const [businessType, setBusinessType] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [timezone, setTimezone] = useState("Asia/Dhaka");
  const [defaultLocale, setDefaultLocale] = useState<Locale>(locale);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdStore, setCreatedStore] = useState<StoreRecord | null>(null);

  useEffect(() => {
    let active = true;

    async function loadStores() {
      try {
        const response = await fetch("/api/v1/stores", {
          cache: "no-store",
          credentials: "same-origin",
        });

        if (!active) {
          return;
        }

        if (response.status === 401) {
          setAccess("anonymous");
        } else if (response.ok) {
          const result = (await response.json()) as StoreResponse;
          setAccountEmail(result.user?.email ?? "");
          setStores(result.stores ?? []);
          setAccess(
            result.user?.hasTotp && result.session?.mfaVerifiedAt
              ? "ready"
              : "mfa-required",
          );
        } else {
          setAccess("error");
        }
      } catch {
        if (active) {
          setAccess("error");
        }
      }
    }

    void loadStores();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const candidate = slug.trim();
    if (getSlugFormatStatus(candidate) !== "checking") {
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(
            `/api/v1/stores/subdomain-availability?slug=${encodeURIComponent(candidate)}`,
            {
              cache: "no-store",
              credentials: "same-origin",
              signal: controller.signal,
            },
          );
          if (!response.ok) {
            throw new Error("Subdomain availability could not be checked.");
          }

          const result = (await response.json()) as {
            available?: boolean;
            reason?: "taken" | "reserved" | null;
          };
          if (
            typeof result.available !== "boolean" ||
            (result.available
              ? result.reason !== null
              : result.reason !== "taken" && result.reason !== "reserved")
          ) {
            throw new Error("Subdomain availability response is invalid.");
          }
          if (controller.signal.aborted) {
            return;
          }
          setSlugStatus(
            result.available
              ? "available"
              : result.reason === "reserved"
                ? "reserved"
                : "taken",
          );
        } catch {
          if (!controller.signal.aborted) {
            setSlugStatus("error");
          }
        }
      })();
    }, 300);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [slug]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const response = await fetch("/api/v1/stores", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          businessType,
          contactPhone,
          address,
          timezone,
          defaultLocale,
        }),
      });
      const result = (await response.json()) as StoreResponse;

      if (!response.ok) {
        const apiError = result.error;
        setError(apiError?.message ?? t("storeCreateFailed"));
        setFieldErrors(
          Object.fromEntries(
            (apiError?.fieldErrors ?? []).map(({ field, message }) => [
              field,
              message,
            ]),
          ),
        );
        return;
      }

      const store = result.store;
      if (!store) {
        setError(t("storeCreateFailed"));
        return;
      }

      setCreatedStore(store);
      setStores((current) => [store, ...current]);
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="store-setup-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("shopCatalog")}</p>
          <h1>{t("createStoreTitle")}</h1>
          <p className="page-intro">{t("createStoreIntro")}</p>
        </div>
      </div>

      {access === "checking" && (
        <section aria-live="polite" className="store-setup-card">
          <p>{t("checkingAccount")}</p>
        </section>
      )}

      {access === "anonymous" && (
        <section className="store-setup-card" role="status">
          <h2>{t("signInRequiredTitle")}</h2>
          <p>{t("signInRequiredForStore")}</p>
          <Link className="primary-link" href="/login">
            {t("signInButton")}
          </Link>
          <p>
            {t("needAccount")} <Link href="/register">{t("registerNow")}</Link>
          </p>
        </section>
      )}

      {access === "mfa-required" && (
        <section className="store-setup-card" role="status">
          <h2>{t("twoFactorRequiredTitle")}</h2>
          <p>{t("twoFactorRequiredForStore")}</p>
          <Link className="primary-link" href="/settings/security">
            {t("totpSetupRequiredLink")}
          </Link>
        </section>
      )}

      {access === "error" && (
        <section className="store-setup-card" role="alert">
          <h2>{t("storeAccessCheckFailed")}</h2>
          <p>{t("networkRequestFailed")}</p>
        </section>
      )}

      {access === "ready" && !createdStore && (
        <form className="store-setup-card store-setup-form" onSubmit={submit}>
          <div className="store-form-intro">
            <h2>{t("storeBasicsTitle")}</h2>
            <p>{t("storeBasicsText")}</p>
          </div>

          <div className="store-form-fields">
            <div className="store-field">
              <label htmlFor="store-owner-email">{t("storeOwnerEmailLabel")}</label>
              <input
                autoComplete="email"
                id="store-owner-email"
                readOnly
                value={accountEmail}
              />
              <span className="field-help">{t("storeOwnerEmailHelp")}</span>
            </div>

            <div className="store-field">
              <label htmlFor="store-name">{t("storeNameLabel")}</label>
              <input
                autoComplete="organization"
                id="store-name"
                maxLength={100}
                minLength={2}
                name="name"
                onChange={(event) => setName(event.target.value)}
                aria-describedby={fieldErrors.name ? "store-name-error" : undefined}
                aria-invalid={Boolean(fieldErrors.name)}
                required
                value={name}
              />
              {fieldErrors.name && (
                <span className="field-error" id="store-name-error">
                  {fieldErrors.name}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-slug">{t("storeLinkLabel")}</label>
              <input
                autoCapitalize="none"
                autoComplete="off"
                id="store-slug"
                maxLength={40}
                minLength={3}
                name="slug"
                onChange={(event) => {
                  const value = event.target.value;
                  setSlug(value);
                  setSlugStatus(getSlugFormatStatus(value));
                }}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                aria-describedby={
                  fieldErrors.slug
                    ? "store-link-help store-link-status store-link-error"
                    : "store-link-help store-link-status"
                }
                aria-invalid={Boolean(fieldErrors.slug)}
                required
                value={slug}
              />
              <span className="field-help" id="store-link-help">
                {t("storeLinkHelp")}
              </span>
              {slugStatus !== "idle" && (
                <span
                  className={`field-help subdomain-status is-${slugStatus}`}
                  id="store-link-status"
                  role="status"
                >
                  {t(slugStatusMessages[slugStatus])}
                </span>
              )}
              {fieldErrors.slug && (
                <span className="field-error" id="store-link-error">
                  {fieldErrors.slug}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-business-type">
                {t("storeBusinessTypeLabel")}
              </label>
              <input
                autoComplete="organization-title"
                id="store-business-type"
                maxLength={80}
                minLength={2}
                name="businessType"
                onChange={(event) => setBusinessType(event.target.value)}
                aria-describedby={
                  fieldErrors.businessType ? "store-business-type-error" : undefined
                }
                aria-invalid={Boolean(fieldErrors.businessType)}
                required
                value={businessType}
              />
              {fieldErrors.businessType && (
                <span className="field-error" id="store-business-type-error">
                  {fieldErrors.businessType}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-contact-phone">
                {t("storeContactPhoneLabel")}
              </label>
              <input
                autoComplete="tel"
                id="store-contact-phone"
                maxLength={32}
                name="contactPhone"
                onChange={(event) => setContactPhone(event.target.value)}
                aria-describedby={
                  fieldErrors.contactPhone
                    ? "store-contact-phone-help store-contact-phone-error"
                    : "store-contact-phone-help"
                }
                aria-invalid={Boolean(fieldErrors.contactPhone)}
                value={contactPhone}
              />
              <span className="field-help" id="store-contact-phone-help">
                {t("bangladeshPhoneHelp")}
              </span>
              {fieldErrors.contactPhone && (
                <span className="field-error" id="store-contact-phone-error">
                  {fieldErrors.contactPhone}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-address">{t("storeAddressLabel")}</label>
              <input
                autoComplete="street-address"
                id="store-address"
                maxLength={300}
                minLength={5}
                name="address"
                onChange={(event) => setAddress(event.target.value)}
                aria-describedby={fieldErrors.address ? "store-address-error" : undefined}
                aria-invalid={Boolean(fieldErrors.address)}
                required
                value={address}
              />
              {fieldErrors.address && (
                <span className="field-error" id="store-address-error">
                  {fieldErrors.address}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-locale">{t("storeLanguageLabel")}</label>
              <select
                id="store-locale"
                name="defaultLocale"
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "bn" || value === "en") {
                    setDefaultLocale(value);
                  }
                }}
                aria-describedby={
                  fieldErrors.defaultLocale ? "store-locale-error" : undefined
                }
                aria-invalid={Boolean(fieldErrors.defaultLocale)}
                value={defaultLocale}
              >
                <option value="bn">{t("bangla")}</option>
                <option value="en">{t("english")}</option>
              </select>
              {fieldErrors.defaultLocale && (
                <span className="field-error" id="store-locale-error">
                  {fieldErrors.defaultLocale}
                </span>
              )}
            </div>

            <div className="store-field">
              <label htmlFor="store-timezone">{t("storeTimezoneLabel")}</label>
              <input
                autoComplete="off"
                id="store-timezone"
                maxLength={64}
                name="timezone"
                onChange={(event) => setTimezone(event.target.value)}
                aria-describedby={
                  fieldErrors.timezone ? "store-timezone-help store-timezone-error" : "store-timezone-help"
                }
                aria-invalid={Boolean(fieldErrors.timezone)}
                required
                value={timezone}
              />
              <span className="field-help" id="store-timezone-help">
                {t("storeTimezoneHelp")}
              </span>
              {fieldErrors.timezone && (
                <span className="field-error" id="store-timezone-error">
                  {fieldErrors.timezone}
                </span>
              )}
            </div>
          </div>

          {error && (
            <p aria-live="polite" className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="store-form-footer">
            <p>{t("storeDraftPrivacy")}</p>
            <button
              className="primary-button"
              disabled={submitting || slugStatus !== "available"}
              type="submit"
            >
              {submitting ? t("creatingStore") : t("createStoreButton")}
            </button>
          </div>
        </form>
      )}

      {stores.length > 0 && (
        <section aria-labelledby="your-stores-title" className="store-setup-card">
          <div className="store-form-intro">
            <h2 id="your-stores-title">{t("yourStoresTitle")}</h2>
            <p>{t("yourStoresHelp")}</p>
          </div>
          <ul className="onboarding-store-list">
            {stores.map((store) => (
              <li key={store.id}>
                <div>
                  <strong>{store.name}</strong>
                  <span>{store.slug}</span>
                  <span>
                    {[store.businessType, store.timezone, store.address]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <Link
                  className="secondary-button"
                  href={access === "ready" ? "/products" : "/settings/security"}
                >
                  {t("continueStoreSetup")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {createdStore && (
        <section className="store-setup-card store-created" role="status">
          <span aria-hidden="true" className="notice-icon">
            ✓
          </span>
          <div>
            <p className="eyebrow">{t("storeCreatedLabel")}</p>
            <h2>{createdStore.name}</h2>
            <p>{t("storeCreatedDraftText")}</p>
            <p className="store-created-slug">{createdStore.slug}</p>
            <Link className="primary-link" href="/products">
              {t("nextAddProducts")}
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
