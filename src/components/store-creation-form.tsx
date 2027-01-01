"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import type { Locale } from "@/i18n/messages";

type AccessState =
  | "checking"
  | "ready"
  | "anonymous"
  | "mfa-required"
  | "error";
type CreatedStore = {
  name: string;
  slug: string;
};

type ApiError = {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: { field: string; message: string }[];
  };
};

export function StoreCreationForm() {
  const { locale, t } = useLocale();
  const [access, setAccess] = useState<AccessState>("checking");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [defaultLocale, setDefaultLocale] = useState<Locale>(locale);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdStore, setCreatedStore] = useState<CreatedStore | null>(null);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const response = await fetch("/api/v1/me", {
          cache: "no-store",
          credentials: "same-origin",
        });

        if (!active) {
          return;
        }

        if (response.status === 401) {
          setAccess("anonymous");
        } else if (response.ok) {
          const result = (await response.json()) as {
            user?: { hasTotp?: boolean };
            session?: { mfaVerifiedAt?: string | null };
          };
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

    void checkSession();
    return () => {
      active = false;
    };
  }, []);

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
        body: JSON.stringify({ name, slug, defaultLocale }),
      });
      const result = (await response.json()) as
        | { store?: CreatedStore }
        | ApiError;

      if (!response.ok) {
        const apiError = (result as ApiError).error;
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

      const store = (result as { store?: CreatedStore }).store;
      if (!store) {
        setError(t("storeCreateFailed"));
        return;
      }

      setCreatedStore(store);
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
          <p className="module-note">{t("signInNotAvailableYet")}</p>
          <Link className="primary-link" href="/login">
            {t("signInButton")}
          </Link>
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
                onChange={(event) => setSlug(event.target.value)}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                aria-describedby={
                  fieldErrors.slug ? "store-link-help store-link-error" : "store-link-help"
                }
                aria-invalid={Boolean(fieldErrors.slug)}
                required
                value={slug}
              />
              <span className="field-help" id="store-link-help">
                {t("storeLinkHelp")}
              </span>
              {fieldErrors.slug && (
                <span className="field-error" id="store-link-error">
                  {fieldErrors.slug}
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
          </div>

          {error && (
            <p aria-live="polite" className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="store-form-footer">
            <p>{t("storeDraftPrivacy")}</p>
            <button className="primary-button" disabled={submitting} type="submit">
              {submitting ? t("creatingStore") : t("createStoreButton")}
            </button>
          </div>
        </form>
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
            <Link className="primary-link" href="/">
              {t("backHome")}
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
