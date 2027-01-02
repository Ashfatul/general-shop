"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SearchableSelect,
  SkeletonForm,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";

type StoreOption = { id: string; name: string };

type StorefrontDay = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";
type StorefrontHours = Record<
  StorefrontDay,
  { open: string; close: string } | null
>;
type StorefrontThemeToken = "default" | "emerald" | "amber";
type SocialLink = { label: string; url: string };

type ProfileRecord = {
  displayName: string;
  story: string | null;
  contact: {
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  hours: StorefrontHours;
  policies: {
    returns: string | null;
    delivery: string | null;
    privacy: string | null;
  };
  socialLinks: SocialLink[];
  themeToken: StorefrontThemeToken;
  catalogVisible: boolean;
  draftVersion: number;
  isPublished: boolean;
  publishedVersion: number | null;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
};

type ShopState = {
  id: string;
  name: string;
  slug: string;
  reviewStatus: string;
  serviceStatus: string;
  platformHostname: string;
  canPublish: boolean;
  publishBlockReason: "REVIEW_NOT_APPROVED" | "SERVICE_NOT_ACTIVE" | null;
};

type DraftState = {
  displayName: string;
  story: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  hours: StorefrontHours;
  deliveryPolicy: string;
  returnPolicy: string;
  privacyPolicy: string;
  socialLinks: SocialLink[];
  themeToken: StorefrontThemeToken;
  catalogVisible: boolean;
};

type ApiError = {
  error?: {
    message?: string;
    fieldErrors?: { field: string; message: string }[];
  };
};

type ProfileResponse = ApiError & {
  shop?: ShopState;
  profile?: ProfileRecord;
};

const orderedDays: StorefrontDay[] = [
  "sat",
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
];
const weekdayNumbers: Record<StorefrontDay, number> = {
  sat: 6,
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
};
const themes: StorefrontThemeToken[] = ["default", "emerald", "amber"];
const themeMessages = {
  default: "storefrontThemeDefault",
  emerald: "storefrontThemeEmerald",
  amber: "storefrontThemeAmber",
} as const;

function draftFromProfile(profile: ProfileRecord): DraftState {
  return {
    displayName: profile.displayName,
    story: profile.story ?? "",
    contactPhone: profile.contact.phone ?? "",
    contactEmail: profile.contact.email ?? "",
    contactAddress: profile.contact.address ?? "",
    hours: profile.hours,
    deliveryPolicy: profile.policies.delivery ?? "",
    returnPolicy: profile.policies.returns ?? "",
    privacyPolicy: profile.policies.privacy ?? "",
    socialLinks: profile.socialLinks,
    themeToken: profile.themeToken,
    catalogVisible: profile.catalogVisible,
  };
}

function platformUrl(hostname: string) {
  if (typeof window === "undefined") {
    return `http://${hostname}/`;
  }
  const port =
    hostname.endsWith("localhost") && window.location.port
      ? `:${window.location.port}`
      : "";
  return `${window.location.protocol}//${hostname}${port}/`;
}

export function StorefrontProfileManager({ stores }: { stores: StoreOption[] }) {
  const { locale, t } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(stores);
  const [shop, setShop] = useState<ShopState | null>(null);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    { field: string; message: string }[]
  >([]);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setFieldErrors([]);
    setNotice("");
    setProfile(null);
    setDraft(null);
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/storefront-profile`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ProfileResponse;
      if (!response.ok || !result.profile || !result.shop) {
        throw new Error(result.error?.message ?? t("storefrontLoadFailed"));
      }
      setShop(result.shop);
      setProfile(result.profile);
      setDraft(draftFromProfile(result.profile));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : t("storefrontLoadFailed"),
      );
    } finally {
      setLoading(false);
    }
  }, [shopId, t]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  function updateDraft(patch: Partial<DraftState>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }

  function updateHours(day: StorefrontDay, patch: Partial<{ open: string; close: string }>) {
    setDraft((current) => {
      if (!current) return current;
      const existing = current.hours[day] ?? { open: "09:00", close: "21:00" };
      return {
        ...current,
        hours: { ...current.hours, [day]: { ...existing, ...patch } },
      };
    });
  }

  function toggleDay(day: StorefrontDay, open: boolean) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        hours: {
          ...current.hours,
          [day]: open
            ? (current.hours[day] ?? { open: "09:00", close: "21:00" })
            : null,
        },
      };
    });
  }

  function updateSocialLink(index: number, patch: Partial<SocialLink>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            socialLinks: current.socialLinks.map((link, linkIndex) =>
              linkIndex === index ? { ...link, ...patch } : link,
            ),
          }
        : current,
    );
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !draft) return;
    setSaving(true);
    setError("");
    setFieldErrors([]);
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/storefront-profile`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftVersion: profile.draftVersion,
          displayName: draft.displayName,
          story: draft.story || null,
          contact: {
            phone: draft.contactPhone || null,
            email: draft.contactEmail || null,
            address: draft.contactAddress || null,
          },
          hours: draft.hours,
          policies: {
            returns: draft.returnPolicy || null,
            delivery: draft.deliveryPolicy || null,
            privacy: draft.privacyPolicy || null,
          },
          socialLinks: draft.socialLinks.filter(
            (link) => link.label.trim() || link.url.trim(),
          ),
          themeToken: draft.themeToken,
          catalogVisible: draft.catalogVisible,
        }),
      });
      const result = (await response.json()) as ProfileResponse;
      if (!response.ok || !result.profile || !result.shop) {
        setError(result.error?.message ?? t("storefrontRequestFailed"));
        setFieldErrors(result.error?.fieldErrors ?? []);
        return;
      }
      setShop(result.shop);
      setProfile(result.profile);
      setDraft(draftFromProfile(result.profile));
      setNotice(t("storefrontProfileSaved"));
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function publishStorefront() {
    if (!profile) return;
    setPublishing(true);
    setError("");
    setFieldErrors([]);
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/storefront-profile/publish`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ProfileResponse;
      if (!response.ok || !result.profile || !result.shop) {
        setError(result.error?.message ?? t("storefrontRequestFailed"));
        return;
      }
      setProfile(result.profile);
      setShop(result.shop);
      setDraft(draftFromProfile(result.profile));
      setNotice(t("storefrontPublishSuccess"));
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setPublishing(false);
    }
  }

  async function unpublishStorefront() {
    if (!profile) return;
    setUnpublishing(true);
    setError("");
    setFieldErrors([]);
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/storefront-profile/unpublish`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ProfileResponse;
      if (!response.ok || !result.profile || !result.shop) {
        setError(result.error?.message ?? t("storefrontRequestFailed"));
        return;
      }
      setProfile(result.profile);
      setShop(result.shop);
      setDraft(draftFromProfile(result.profile));
      setNotice(t("storefrontUnpublishSuccess"));
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setUnpublishing(false);
    }
  }

  if (stores.length === 0) {
    return (
      <section className="page-stack">
        <PageHeader
          eyebrow={t("storefront")}
          title={t("storefrontProfileTitle")}
          subtitle={t("storefrontProfileIntro")}
        />
        <div className="panel">
          <EmptyState
            icon="store"
            title={t("storefrontNoStores")}
            action={
              <Link className="primary-button" href="/onboarding">
                <Icon className="button-icon" name="plus" />
                <span>{t("createStoreButton")}</span>
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  const isPublished = Boolean(profile?.isPublished);

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={t("storefront")}
        title={t("storefrontProfileTitle")}
        subtitle={t("storefrontProfileIntro")}
        actions={
          stores.length > 1 ? (
            <SearchableSelect
              onChange={selectShop}
              options={stores.map((store) => ({ value: store.id, label: store.name }))}
              value={shopId}
            />
          ) : null
        }
      />

      {error ? (
        <div className="panel">
          <InlineNotice kind="error">
            {error}
            {fieldErrors.length > 0 ? (
              <ul className="field-error-list">
                {fieldErrors.map((fieldError) => (
                  <li key={`${fieldError.field}-${fieldError.message}`}>
                    {fieldError.field}: {fieldError.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </InlineNotice>
        </div>
      ) : null}
      {notice ? <InlineNotice>{notice}</InlineNotice> : null}

      {loading ? (
        <div className="panel">
          <SkeletonForm rows={7} />
        </div>
      ) : !profile && error ? (
        <div className="panel">
          <EmptyState
            icon="alert"
            title={t("storefrontLoadFailed")}
            action={
              <Button
                icon="refresh"
                onClick={() => setReloadKey((current) => current + 1)}
                variant="secondary"
              >
                {t("storefrontRetry")}
              </Button>
            }
          />
        </div>
      ) : profile && draft && shop ? (
        <>
          <div className="panel storefront-status-card">
            <div className="storefront-status-main">
              <span className="stat-icon is-primary">
                <Icon name="storefront" />
              </span>
              <div>
                <h3>{draft.displayName || shop.name}</h3>
                <p>
                  {shop.platformHostname}
                  {profile.publishedAt
                    ? ` · ${t("storefrontPublishedAt")}: ${new Date(
                        profile.publishedAt,
                      ).toLocaleString(locale === "bn" ? "bn-BD" : "en-BD")}`
                    : ""}
                </p>
                <div className="badge-row">
                  <Badge tone={isPublished ? "success" : "warning"}>
                    {t(
                      isPublished
                        ? "storefrontStatusPublished"
                        : "storefrontStatusDraft",
                    )}
                  </Badge>
                  {isPublished && profile.hasUnpublishedChanges ? (
                    <Badge tone="warning">{t("storefrontStatusChanges")}</Badge>
                  ) : null}
                  <Badge tone={statusToneForReview(shop.reviewStatus)}>
                    {shop.reviewStatus}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="storefront-status-actions">
              {isPublished ? (
                <a
                  className="secondary-button"
                  href={platformUrl(shop.platformHostname)}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Icon className="button-icon" name="arrow" />
                  <span>{t("storefrontOpenPublished")}</span>
                </a>
              ) : null}
              {isPublished ? (
                <Button
                  busy={unpublishing}
                  disabled={saving || publishing}
                  icon="x"
                  onClick={() => void unpublishStorefront()}
                  variant="secondary"
                >
                  {unpublishing
                    ? t("storefrontUnpublishing")
                    : t("storefrontUnpublish")}
                </Button>
              ) : null}
              {!isPublished || profile.hasUnpublishedChanges ? (
                <Button
                  busy={publishing}
                  disabled={saving || !shop.canPublish}
                  icon="upload"
                  onClick={() => void publishStorefront()}
                  title={shop.canPublish ? undefined : t("storefrontNotEligible")}
                >
                  {publishing ? t("storefrontPublishing") : t("storefrontPublish")}
                </Button>
              ) : null}
            </div>
            {!shop.canPublish ? (
              <p className="domain-help">{t("storefrontNotEligible")}</p>
            ) : null}
          </div>

          <form className="panel settings-form" onSubmit={saveDraft}>
            <div className="settings-panel-head">
              <div>
                <h3>{isBn ? "স্টোরফ্রন্ট প্রোফাইল" : "Storefront profile"}</h3>
                <p>
                  {isBn
                    ? "পাবলিক স্টোরফ্রন্টে দেখানো তথ্য, সময়সূচি ও নীতিমালা সম্পাদনা করুন।"
                    : "Edit the details, hours, and policies shown on your public storefront."}
                </p>
              </div>
            </div>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="storefront-display-name">
                  {t("storefrontDisplayName")}
                </label>
                <input
                  id="storefront-display-name"
                  maxLength={100}
                  minLength={2}
                  onChange={(event) => updateDraft({ displayName: event.target.value })}
                  required
                  value={draft.displayName}
                />
              </div>
              <div className="field">
                <label htmlFor="storefront-theme">{t("storefrontTheme")}</label>
                <select
                  id="storefront-theme"
                  onChange={(event) =>
                    updateDraft({
                      themeToken: event.target.value as StorefrontThemeToken,
                    })
                  }
                  value={draft.themeToken}
                >
                  {themes.map((theme) => (
                    <option key={theme} value={theme}>
                      {t(themeMessages[theme])}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="storefront-contact-phone">
                  {t("storefrontContactPhone")}
                </label>
                <input
                  autoComplete="tel"
                  id="storefront-contact-phone"
                  maxLength={32}
                  onChange={(event) => updateDraft({ contactPhone: event.target.value })}
                  value={draft.contactPhone}
                />
              </div>
              <div className="field">
                <label htmlFor="storefront-contact-email">
                  {t("storefrontContactEmail")}
                </label>
                <input
                  autoComplete="email"
                  id="storefront-contact-email"
                  maxLength={254}
                  onChange={(event) => updateDraft({ contactEmail: event.target.value })}
                  type="email"
                  value={draft.contactEmail}
                />
              </div>
              <div className="field">
                <label htmlFor="storefront-contact-address">
                  {t("storefrontContactAddress")}
                </label>
                <input
                  autoComplete="street-address"
                  id="storefront-contact-address"
                  maxLength={300}
                  onChange={(event) => updateDraft({ contactAddress: event.target.value })}
                  value={draft.contactAddress}
                />
              </div>
              <div className="field">
                <span className="field-label">{isBn ? "ক্যাটালগ দেখান" : "Catalog visibility"}</span>
                <label className="toggle-row storefront-checkbox-field" htmlFor="storefront-catalog-visible">
                  <input
                    checked={draft.catalogVisible}
                    id="storefront-catalog-visible"
                    onChange={(event) =>
                      updateDraft({ catalogVisible: event.target.checked })
                    }
                    type="checkbox"
                  />
                  <span>{t("storefrontCatalogVisible")}</span>
                </label>
                <span className="field-help">{t("storefrontCatalogVisibleHelp")}</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="storefront-story">{t("storefrontStory")}</label>
              <textarea
                id="storefront-story"
                maxLength={2000}
                onChange={(event) => updateDraft({ story: event.target.value })}
                rows={4}
                value={draft.story}
              />
            </div>

            <fieldset className="storefront-hours-fieldset">
              <legend>{t("storefrontHours")}</legend>
              <div className="storefront-hours-list">
                {orderedDays.map((day) => {
                  const entry = draft.hours[day];
                  const weekday = new Intl.DateTimeFormat(
                    locale === "bn" ? "bn-BD" : "en-US",
                    { weekday: "long", timeZone: "UTC" },
                  ).format(new Date(Date.UTC(2024, 0, 7 + weekdayNumbers[day])));
                  return (
                    <div className="storefront-hours-row" key={day}>
                      <strong>{weekday}</strong>
                      <label>
                        <input
                          checked={entry !== null}
                          onChange={(event) => toggleDay(day, event.target.checked)}
                          type="checkbox"
                        />
                        <span>{t("storefrontOpenDay")}</span>
                      </label>
                      <label>
                        <span>{t("storefrontOpens")}</span>
                        <input
                          disabled={entry === null}
                          onChange={(event) => updateHours(day, { open: event.target.value })}
                          type="time"
                          value={entry?.open ?? "09:00"}
                        />
                      </label>
                      <label>
                        <span>{t("storefrontCloses")}</span>
                        <input
                          disabled={entry === null}
                          onChange={(event) => updateHours(day, { close: event.target.value })}
                          type="time"
                          value={entry?.close ?? "21:00"}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="storefront-delivery-policy">
                  {t("storefrontDeliveryPolicy")}
                </label>
                <textarea
                  id="storefront-delivery-policy"
                  maxLength={1000}
                  onChange={(event) => updateDraft({ deliveryPolicy: event.target.value })}
                  rows={3}
                  value={draft.deliveryPolicy}
                />
              </div>
              <div className="field">
                <label htmlFor="storefront-return-policy">
                  {t("storefrontReturnPolicy")}
                </label>
                <textarea
                  id="storefront-return-policy"
                  maxLength={1000}
                  onChange={(event) => updateDraft({ returnPolicy: event.target.value })}
                  rows={3}
                  value={draft.returnPolicy}
                />
              </div>
              <div className="field">
                <label htmlFor="storefront-privacy-policy">
                  {t("storefrontPrivacyPolicy")}
                </label>
                <textarea
                  id="storefront-privacy-policy"
                  maxLength={1000}
                  onChange={(event) => updateDraft({ privacyPolicy: event.target.value })}
                  rows={3}
                  value={draft.privacyPolicy}
                />
              </div>
            </div>

            <fieldset className="storefront-links-fieldset">
              <legend>{t("storefrontSocialLinks")}</legend>
              {draft.socialLinks.length === 0 ? (
                <p className="field-help">
                  {isBn
                    ? "কোনো সোশ্যাল লিঙ্ক নেই। নিচ থেকে যোগ করুন।"
                    : "No social links yet. Add one below."}
                </p>
              ) : null}
              {draft.socialLinks.map((link, index) => (
                <div className="storefront-link-row" key={`link-${index}`}>
                  <label className="field">
                    <span>{t("storefrontLinkLabel")}</span>
                    <input
                      maxLength={40}
                      onChange={(event) =>
                        updateSocialLink(index, { label: event.target.value })
                      }
                      value={link.label}
                    />
                  </label>
                  <label className="field">
                    <span>{t("storefrontLinkUrl")}</span>
                    <input
                      maxLength={500}
                      onChange={(event) =>
                        updateSocialLink(index, { url: event.target.value })
                      }
                      placeholder="https://"
                      type="url"
                      value={link.url}
                    />
                  </label>
                  <Button
                    icon="trash"
                    onClick={() =>
                      updateDraft({
                        socialLinks: draft.socialLinks.filter(
                          (_, linkIndex) => linkIndex !== index,
                        ),
                      })
                    }
                    variant="ghost"
                  >
                    {t("storefrontRemoveLink")}
                  </Button>
                </div>
              ))}
              {draft.socialLinks.length < 5 ? (
                <Button
                  icon="plus"
                  onClick={() =>
                    updateDraft({
                      socialLinks: [...draft.socialLinks, { label: "", url: "" }],
                    })
                  }
                  variant="secondary"
                >
                  {t("storefrontAddLink")}
                </Button>
              ) : null}
            </fieldset>

            {fieldErrors.length > 0 ? (
              <InlineNotice kind="error">
                <ul className="field-error-list">
                  {fieldErrors.map((fieldError) => (
                    <li key={`${fieldError.field}-${fieldError.message}`}>
                      {fieldError.field}: {fieldError.message}
                    </li>
                  ))}
                </ul>
              </InlineNotice>
            ) : null}

            <div className="form-actions">
              <Button
                busy={saving}
                disabled={publishing || unpublishing}
                icon="save"
                type="submit"
              >
                {saving ? t("storefrontSavingDraft") : t("storefrontSaveDraft")}
              </Button>
            </div>
          </form>
        </>
      ) : null}
    </section>
  );
}

function statusToneForReview(status: string): "success" | "warning" | "danger" | "neutral" | "info" {
  if (status === "APPROVED") return "success";
  if (status === "REJECTED") return "danger";
  if (status === "PENDING" || status === "CHANGES_REQUESTED" || status === "DRAFT") {
    return "warning";
  }
  return "neutral";
}
