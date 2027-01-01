"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";

type StoreOption = { id: string; name: string };
type DomainState =
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "PROVISIONING_TLS"
  | "ACTIVE"
  | "DISABLED"
  | "FAILED";
type DomainRecord = {
  id: string;
  hostname: string;
  state: DomainState;
  createdAt: string;
  tlsReadyAt: string | null;
  verificationValue: string | null;
};
type DomainResponse = {
  domains?: DomainRecord[];
  domain?: DomainRecord;
  error?: { message?: string };
};

const domainStateMessages: Record<DomainState, MessageKey> = {
  PENDING_VERIFICATION: "customDomainStatusPending",
  VERIFIED: "customDomainStatusVerified",
  PROVISIONING_TLS: "customDomainStatusProvisioning",
  ACTIVE: "customDomainStatusActive",
  DISABLED: "customDomainStatusDisabled",
  FAILED: "customDomainStatusFailed",
};

export function ShopDomainManager({ stores }: { stores: StoreOption[] }) {
  const { t } = useLocale();
  const [shopId, setShopId] = useState(stores[0]?.id ?? "");
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [hostname, setHostname] = useState("");
  const [loading, setLoading] = useState(Boolean(stores.length));
  const [submitting, setSubmitting] = useState(false);
  const [verifyingDomainId, setVerifyingDomainId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!shopId) {
      return;
    }

    const controller = new AbortController();

    async function loadDomains() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/domains`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result = (await response.json()) as DomainResponse;
        if (!response.ok) {
          throw new Error(result.error?.message ?? t("customDomainLoadFailed"));
        }
        setDomains(result.domains ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t("customDomainLoadFailed"),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadDomains();
    return () => controller.abort();
  }, [shopId, t]);

  async function addDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/v1/shops/${shopId}/domains`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostname }),
      });
      const result = (await response.json()) as DomainResponse;
      const domain = result.domain;
      if (!response.ok || !domain) {
        setError(result.error?.message ?? t("customDomainLoadFailed"));
        return;
      }

      setDomains((current) => [...current, domain]);
      setHostname("");
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyDomain(domainId: string) {
    setVerifyingDomainId(domainId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/domains/${domainId}/verify`,
        { method: "POST", credentials: "same-origin" },
      );
      const result = (await response.json()) as DomainResponse;
      if (!response.ok || !result.domain) {
        setError(result.error?.message ?? t("customDomainLoadFailed"));
        return;
      }

      setDomains((current) =>
        current.map((domain) =>
          domain.id === domainId
            ? {
                ...domain,
                ...result.domain,
                verificationValue: null,
              }
            : domain,
        ),
      );
      setNotice(t("customDomainPlatformPending"));
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setVerifyingDomainId("");
    }
  }

  return (
    <section className="store-setup-page domain-settings-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("storefront")}</p>
          <h1>{t("customDomainsTitle")}</h1>
          <p className="page-intro">{t("customDomainsIntro")}</p>
        </div>
      </div>

      {stores.length === 0 ? (
        <section className="store-setup-card">
          <p>{t("yourStoresTitle")}</p>
          <Link className="primary-link" href="/onboarding">
            {t("createStoreButton")}
          </Link>
        </section>
      ) : (
        <>
          {stores.length > 1 ? (
            <label className="domain-store-select">
              <span>{t("chooseStoreLabel")}</span>
              <select
                onChange={(event) => {
                  setDomains([]);
                  setLoading(true);
                  setError("");
                  setShopId(event.target.value);
                }}
                value={shopId}
              >
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {!loading && !error && domains.length === 0 ? (
            <form className="store-setup-card domain-add-form" onSubmit={addDomain}>
              <label className="store-field" htmlFor="custom-domain-hostname">
                <span>{t("customDomainInputLabel")}</span>
                <input
                  autoCapitalize="none"
                  autoComplete="url"
                  id="custom-domain-hostname"
                  maxLength={253}
                  onChange={(event) => setHostname(event.target.value)}
                  placeholder="shop.example.com"
                  required
                  value={hostname}
                />
                <span className="field-help">{t("customDomainInputHelp")}</span>
              </label>
              <button
                className="primary-button"
                disabled={submitting || !shopId}
                type="submit"
              >
                {submitting ? t("addingCustomDomain") : t("addCustomDomain")}
              </button>
            </form>
          ) : domains.length > 0 ? (
            <p className="domain-help">{t("customDomainLimitReached")}</p>
          ) : null}

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="domain-notice" role="status">
              {notice}
            </p>
          ) : null}

          <section aria-live="polite" className="store-setup-card domain-list">
            {loading ? (
              <p>{t("checkingAccount")}</p>
            ) : domains.length === 0 ? (
              <p>{t("customDomainListEmpty")}</p>
            ) : (
              <ul>
                {domains.map((domain) => (
                  <li key={domain.id}>
                    <div className="domain-card-heading">
                      <div>
                        <h2>{domain.hostname}</h2>
                        <span className={`domain-state is-${domain.state.toLowerCase()}`}>
                          {t(domainStateMessages[domain.state])}
                        </span>
                      </div>
                      {domain.state === "PENDING_VERIFICATION" ? (
                        <button
                          className="secondary-button"
                          disabled={verifyingDomainId === domain.id}
                          onClick={() => void verifyDomain(domain.id)}
                          type="button"
                        >
                          {verifyingDomainId === domain.id
                            ? t("checkingCustomDomain")
                            : t("verifyCustomDomain")}
                        </button>
                      ) : null}
                    </div>
                    {domain.verificationValue ? (
                      <div className="domain-dns-instructions">
                        <p>{t("customDomainTxtInstructions")}</p>
                        <dl>
                          <div>
                            <dt>{t("customDomainTxtName")}</dt>
                            <dd>_general-shop-verification.{domain.hostname}</dd>
                          </div>
                          <div>
                            <dt>{t("customDomainTxtValue")}</dt>
                            <dd>{domain.verificationValue}</dd>
                          </div>
                        </dl>
                      </div>
                    ) : domain.state === "VERIFIED" ? (
                      <p className="domain-help">{t("customDomainPlatformPending")}</p>
                    ) : domain.state === "ACTIVE" ? (
                      <p className="domain-help">{t("customDomainActive")}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
