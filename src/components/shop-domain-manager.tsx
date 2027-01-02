"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  SearchableSelect,
  SkeletonTable,
  statusTone,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";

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
  dnsTarget?: { cname: string };
  deleted?: boolean;
  error?: { code?: string; message?: string };
};

const STATE_LABELS: Record<DomainState, { en: string; bn: string }> = {
  PENDING_VERIFICATION: { en: "Pending verification", bn: "যাচাইকরণ বাকি" },
  VERIFIED: { en: "Verified", bn: "যাচাইকৃত" },
  PROVISIONING_TLS: { en: "Provisioning SSL", bn: "SSL সেটআপ চলছে" },
  ACTIVE: { en: "Active", bn: "সক্রিয়" },
  DISABLED: { en: "Disabled", bn: "নিষ্ক্রিয়" },
  FAILED: { en: "Failed", bn: "ব্যর্থ" },
};

function formatDate(value: string | null, locale: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}

export function ShopDomainManager({ stores }: { stores: StoreOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(stores);
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [cnameTarget, setCnameTarget] = useState("");
  const [hostname, setHostname] = useState("");
  const [loading, setLoading] = useState(Boolean(shopId));
  const [submitting, setSubmitting] = useState(false);
  const [verifyingId, setVerifyingId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedKey, setCopiedKey] = useState("");

  const load = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/domains`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as DomainResponse;
      if (!response.ok) {
        setError(
          result.error?.message ??
            (isBn ? "ডোমেইন লোড করা যায়নি।" : "Could not load domains."),
        );
        return;
      }
      setDomains(result.domains ?? []);
      setCnameTarget(result.dnsTarget?.cname ?? "");
    } catch {
      setError(
        isBn ? "ডোমেইন লোড করা যায়নি।" : "Could not load domains.",
      );
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/domains`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostname: hostname.trim() }),
      });
      const result = (await response.json()) as DomainResponse;
      if (!response.ok || !result.domain) {
        setError(
          result.error?.message ??
            (isBn ? "ডোমেইন যোগ করা যায়নি।" : "Could not add domain."),
        );
        return;
      }
      setDomains((current) => [...current, result.domain as DomainRecord]);
      setHostname("");
      setNotice(
        isBn
          ? "ডোমেইন যোগ হয়েছে। এখন DNS রেকর্ড যোগ করুন।"
          : "Domain added. Add the DNS records below to verify it.",
      );
      await load();
    } catch {
      setError(isBn ? "ডোমেইন যোগ করা যায়নি।" : "Could not add domain.");
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyDomain(domainId: string) {
    if (!shopId) return;
    setVerifyingId(domainId);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/domains/${domainId}/verify`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result = (await response.json()) as DomainResponse;
      if (!response.ok || !result.domain) {
        setError(
          result.error?.message ??
            (isBn ? "ডোমেইন যাচাই করা যায়নি।" : "Could not verify domain."),
        );
        return;
      }
      setNotice(
        isBn
          ? "ডোমেইন যাচাই হয়েছে। প্ল্যাটফর্ম SSL সেটআপ করবে।"
          : "Domain verified. The platform will provision SSL shortly.",
      );
      await load();
    } catch {
      setError(isBn ? "ডোমেইন যাচাই করা যায়নি।" : "Could not verify domain.");
    } finally {
      setVerifyingId("");
    }
  }

  async function removeDomain(domain: DomainRecord) {
    if (!shopId) return;
    if (
      !window.confirm(
        isBn
          ? `${domain.hostname} মুছে ফেলবেন? এই ডোমেইন আর স্টোরের সাথে যুক্ত থাকবে না।`
          : `Remove ${domain.hostname}? It will stop serving this store.`,
      )
    ) {
      return;
    }
    setDeletingId(domain.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/domains/${domain.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as DomainResponse;
      if (!response.ok) {
        setError(
          result.error?.message ??
            (isBn ? "ডোমেইন মুছে ফেলা যায়নি।" : "Could not remove domain."),
        );
        return;
      }
      setDomains((current) => current.filter((entry) => entry.id !== domain.id));
      setNotice(isBn ? "ডোমেইন মুছে ফেলা হয়েছে।" : "Domain removed.");
    } catch {
      setError(isBn ? "ডোমেইন মুছে ফেলা যায়নি।" : "Could not remove domain.");
    } finally {
      setDeletingId("");
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      setCopiedKey("");
    }
  }

  if (stores.length === 0) {
    return (
      <div className="panel">
        <EmptyState
          icon="store"
          title={isBn ? "কোনো সক্রিয় স্টোর নেই" : "No active store yet"}
          description={
            isBn
              ? "কাস্টম ডোমেইন যোগ করতে প্রথমে একটি স্টোর তৈরি করুন।"
              : "Create a store first to connect a custom domain."
          }
          action={
            <Link className="primary-button" href="/onboarding">
              <Icon className="button-icon" name="plus" />
              <span>{isBn ? "স্টোর তৈরি করুন" : "Create store"}</span>
            </Link>
          }
        />
      </div>
    );
  }

  const hasDomain = domains.length > 0;

  return (
    <div className="settings-section-stack">
      {stores.length > 1 ? (
        <div className="panel settings-panel">
          <div className="settings-panel-head">
            <div>
              <h3>{isBn ? "স্টোর নির্বাচন" : "Select store"}</h3>
              <p>
                {isBn
                  ? "কোন স্টোরের ডোমেইন পরিচালনা করবেন তা বেছে নিন।"
                  : "Choose which store's domain settings to manage."}
              </p>
            </div>
            <SearchableSelect
              onChange={selectShop}
              options={stores.map((store) => ({ value: store.id, label: store.name }))}
              value={shopId}
            />
          </div>
        </div>
      ) : null}

      {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
      {notice ? <InlineNotice>{notice}</InlineNotice> : null}

      <div className="panel settings-panel">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "কাস্টম ডোমেইন" : "Custom domain"}</h3>
            <p>
              {isBn
                ? "নিজের ডোমেইন যুক্ত করুন এবং DNS রেকর্ড কনফিগার করুন। স্টোরের সাবডোমেইন সবসময় সক্রিয় থাকবে।"
                : "Connect your own domain and configure DNS records. Your store subdomain always stays active."}
            </p>
          </div>
          <Badge tone={hasDomain ? "primary" : "neutral"}>
            {hasDomain
              ? isBn
                ? "১টি ডোমেইন যুক্ত"
                : "1 domain connected"
              : isBn
                ? "ডোমেইন নেই"
                : "No domain"}
          </Badge>
        </div>

        {loading ? (
          <SkeletonTable columns={3} rows={3} />
        ) : hasDomain ? (
          <ul className="domain-list">
            {domains.map((domain) => {
              const label = STATE_LABELS[domain.state];
              const pending = domain.state === "PENDING_VERIFICATION";
              return (
                <li key={domain.id}>
                  <div className="domain-card-heading">
                    <div>
                      <h2>{domain.hostname}</h2>
                      <div className="badge-row">
                        <Badge tone={statusTone(domain.state)}>
                          {isBn ? label.bn : label.en}
                        </Badge>
                        <span className="domain-help">
                          {isBn ? "যোগ হয়েছে" : "Added"} {formatDate(domain.createdAt, locale)}
                        </span>
                      </div>
                    </div>
                    <div className="row-actions">
                      {pending ? (
                        <Button
                          busy={verifyingId === domain.id}
                          icon="refresh"
                          onClick={() => void verifyDomain(domain.id)}
                        >
                          {isBn ? "যাচাই করুন" : "Verify domain"}
                        </Button>
                      ) : null}
                      {domain.state === "ACTIVE" ? (
                        <a
                          className="secondary-button"
                          href={`https://${domain.hostname}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <Icon className="button-icon" name="arrow" />
                          <span>{isBn ? "ভিজিট করুন" : "Visit site"}</span>
                        </a>
                      ) : null}
                      <Button
                        busy={deletingId === domain.id}
                        icon="trash"
                        onClick={() => void removeDomain(domain)}
                        variant="ghost"
                      >
                        {isBn ? "মুছুন" : "Remove"}
                      </Button>
                    </div>
                  </div>

                  <div className="domain-dns-instructions">
                    <p>
                      {isBn
                        ? "আপনার DNS প্রোভাইডারে (Cloudflare, Namecheap, GoDaddy ইত্যাদি) নিচের রেকর্ডগুলো যোগ করুন:"
                        : "Add the following records at your DNS provider (Cloudflare, Namecheap, GoDaddy, etc.):"}
                    </p>
                    <dl>
                      <div>
                        <dt>
                          <Badge tone="primary">CNAME</Badge> {isBn ? "নাম" : "Name"}
                        </dt>
                        <dd>
                          <span className="copy-value">
                            <code>{domain.hostname}</code>
                            <button
                              aria-label={isBn ? "কপি করুন" : "Copy hostname"}
                              className="icon-button"
                              onClick={() => void copyValue(`cname-name-${domain.id}`, domain.hostname)}
                              type="button"
                            >
                              <Icon name={copiedKey === `cname-name-${domain.id}` ? "check" : "file"} />
                            </button>
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt>
                          <Badge tone="primary">CNAME</Badge> {isBn ? "মান / টার্গেট" : "Value / target"}
                        </dt>
                        <dd>
                          <span className="copy-value">
                            <code>{cnameTarget || "—"}</code>
                            {cnameTarget ? (
                              <button
                                aria-label={isBn ? "কপি করুন" : "Copy target"}
                                className="icon-button"
                                onClick={() => void copyValue(`cname-target-${domain.id}`, cnameTarget)}
                                type="button"
                              >
                                <Icon name={copiedKey === `cname-target-${domain.id}` ? "check" : "file"} />
                              </button>
                            ) : null}
                          </span>
                        </dd>
                      </div>
                      {domain.verificationValue ? (
                        <>
                          <div>
                            <dt>
                              <Badge tone="warning">TXT</Badge> {isBn ? "নাম" : "Name"}
                            </dt>
                            <dd>
                              <span className="copy-value">
                                <code>_general-shop-verification.{domain.hostname}</code>
                                <button
                                  aria-label={isBn ? "কপি করুন" : "Copy TXT name"}
                                  className="icon-button"
                                  onClick={() =>
                                    void copyValue(
                                      `txt-name-${domain.id}`,
                                      `_general-shop-verification.${domain.hostname}`,
                                    )
                                  }
                                  type="button"
                                >
                                  <Icon name={copiedKey === `txt-name-${domain.id}` ? "check" : "file"} />
                                </button>
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt>
                              <Badge tone="warning">TXT</Badge> {isBn ? "মান" : "Value"}
                            </dt>
                            <dd>
                              <span className="copy-value">
                                <code>{domain.verificationValue}</code>
                                <button
                                  aria-label={isBn ? "কপি করুন" : "Copy TXT value"}
                                  className="icon-button"
                                  onClick={() =>
                                    void copyValue(`txt-value-${domain.id}`, domain.verificationValue ?? "")
                                  }
                                  type="button"
                                >
                                  <Icon name={copiedKey === `txt-value-${domain.id}` ? "check" : "file"} />
                                </button>
                              </span>
                            </dd>
                          </div>
                        </>
                      ) : null}
                    </dl>
                    {pending ? (
                      <p className="domain-help">
                        {isBn
                          ? "DNS রেকর্ড প্রসারিত হওয়ার পর “যাচাই করুন” চাপুন। এতে কয়েক মিনিট থেকে কয়েক ঘণ্টা লাগতে পারে।"
                          : "After DNS propagates, press “Verify domain”. Propagation can take minutes to a few hours."}
                      </p>
                    ) : domain.state === "VERIFIED" || domain.state === "PROVISIONING_TLS" ? (
                      <p className="domain-help">
                        {isBn
                          ? "ডোমেইন যাচাই হয়েছে। SSL সার্টিফিকেট সক্রিয় হলে ডোমেইন কাজ শুরু করবে।"
                          : "Domain verified. It will start serving once the SSL certificate is active."}
                      </p>
                    ) : domain.state === "ACTIVE" ? (
                      <p className="domain-help">
                        {isBn
                          ? "ডোমেইন সক্রিয় এবং SSL সহ কাজ করছে।"
                          : "The domain is active and serving over HTTPS."}
                      </p>
                    ) : domain.state === "FAILED" || domain.state === "DISABLED" ? (
                      <p className="domain-help">
                        {isBn
                          ? "এই ডোমেইনে সমস্যা হয়েছে। DNS রেকর্ড যাচাই করে নতুন করে যোগ করুন।"
                          : "Something went wrong with this domain. Check the DNS records or remove and re-add it."}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <form className="domain-add-form" onSubmit={addDomain}>
            <div className="field">
              <label htmlFor="custom-domain-hostname">
                {isBn ? "ডোমেইন হোস্টনেম" : "Domain hostname"}
              </label>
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
              <span className="field-help">
                {isBn
                  ? "সাবডোমেইন সহ সম্পূর্ণ ডোমেইন লিখুন, যেমন shop.example.com"
                  : "Enter the full hostname including subdomain, e.g. shop.example.com"}
              </span>
            </div>
            <Button busy={submitting} icon="plus" type="submit">
              {isBn ? "ডোমেইন যোগ করুন" : "Add domain"}
            </Button>
          </form>
        )}

        <div className="info-notice">
          <span className="inline-icon-text">
            <Icon name="shield" />
            {isBn
              ? "প্রতিটি স্টোরে একটি কাস্টম ডোমেইন সংযুক্ত করা যায়। মুছে ফেললে আবার নতুন করে যোগ করা যাবে।"
              : "Each store can connect one custom domain. Removing it lets you add a new one later."}
          </span>
        </div>
      </div>
    </div>
  );
}
