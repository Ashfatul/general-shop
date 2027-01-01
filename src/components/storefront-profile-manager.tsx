"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";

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
  const [shopId, setShopId] = useState(stores[0]?.id ?? "");
  const [shop, setShop] = useState<ShopState | null>(null);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [loading, setLoading] = useState(Boolean(stores.length));
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    { field: string; message: string }[]
  >([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!shopId) {
      return;
    }

    const controller = new AbortController();

    async function loadProfile() {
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
          signal: controller.signal,
        });
        const result = (await response.json()) as ProfileResponse;
        if (!response.ok || !result.profile || !result.shop) {
          throw new Error(result.error?.message ?? t("storefrontLoadFailed"));
        }
        setShop(result.shop);
        setProfile(result.profile);
        setDraft(draftFromProfile(result.profile));
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t("storefrontLoadFailed"),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [reloadKey, shopId, t]);

  function updateDraft(patch: Partial<DraftState>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }

  function updateHours(day: StorefrontDay, patch: Partial<{ open: string; close: string }>) {
    setDraft((current) => {
      if (!current) return current;
      const existing = current.hours[day] ?? { open: "09:00", close: "21:00" };
      return {
        ...current,
        hours: {
          ...current.hours,
          [day]: { ...existing, ...patch },
        },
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
      const response = await fetch(
        `/api/v1/shops/${shopId}/storefront-profile/publish`,
        {
          method: "POST",
          credentials: "same-origin",
        },
      );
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
      const response = await fetch(
        `/api/v1/shops/${shopId}/storefront-profile/unpublish`,
        {
          method: "POST",
          credentials: "same-origin",
        },
      );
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

  const isPublished = Boolean(profile?.isPublished);

  return (
    <section className="store-setup-page storefront-profile-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("storefront")}</p>
          <h1>{t("storefrontProfileTitle")}</h1>
          <p className="page-intro">{t("storefrontProfileIntro")}</p>
        </div>
      </div>

      {stores.length === 0 ? (
        <div className="store-setup-card">
          <p>{t("storefrontNoStores")}</p>
          <Link className="primary-link" href="/onboarding">
            {t("createStoreButton")}
          </Link>
        </div>
      ) : (
        <>
          {stores.length > 1 ? (
            <label className="domain-store-select">
              <span>{t("storefrontChooseStore")}</span>
              <select
                onChange={(event) => setShopId(event.target.value)}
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

          {error ? (
            <div className="form-error" role="alert">
              <p>{error}</p>
              {fieldErrors.length > 0 ? (
                <ul>
                  {fieldErrors.map((fieldError) => (
                    <li key={`${fieldError.field}-${fieldError.message}`}>
                      {fieldError.field}: {fieldError.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          {notice ? (
            <p className="domain-notice" role="status">
              {notice}
            </p>
          ) : null}

          {loading ? (
            <div className="store-setup-card">
              <p>{t("storefrontLoading")}</p>
            </div>
          ) : !profile && error ? (
            <div className="store-setup-card">
              <button
                className="secondary-button"
                onClick={() => setReloadKey((current) => current + 1)}
                type="button"
              >
                {t("storefrontRetry")}
              </button>
            </div>
          ) : profile && draft && shop ? (
            <>
              <div className="store-setup-card storefront-status-card">
                <div>
                  <h2>{draft.displayName || shop.name}</h2>
                  <p>
                    {shop.platformHostname}
                    {profile.publishedAt
                      ? ` · ${t("storefrontPublishedAt")}: ${new Date(
                          profile.publishedAt,
                        ).toLocaleString(locale === "bn" ? "bn-BD" : "en-BD")}`
                      : ""}
                  </p>
                </div>
                <div className="storefront-status-actions">
                  <div className="storefront-badges">
                    <span
                      className={`domain-state ${isPublished ? "is-active" : ""}`}
                    >
                      {t(
                        isPublished
                          ? "storefrontStatusPublished"
                          : "storefrontStatusDraft",
                      )}
                    </span>
                    {isPublished && profile.hasUnpublishedChanges ? (
                      <span className="domain-state is-failed">
                        {t("storefrontStatusChanges")}
                      </span>
                    ) : null}
                  </div>
                  {isPublished ? (
                    <a
                      className="secondary-button"
                      href={platformUrl(shop.platformHostname)}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {t("storefrontOpenPublished")}
                    </a>
                  ) : null}
                  {isPublished ? (
                    <button
                      className="secondary-button"
                      disabled={unpublishing || saving || publishing}
                      onClick={() => void unpublishStorefront()}
                      type="button"
                    >
                      {unpublishing
                        ? t("storefrontUnpublishing")
                        : t("storefrontUnpublish")}
                    </button>
                  ) : null}
                  {!isPublished || profile.hasUnpublishedChanges ? (
                    <button
                      className="primary-button"
                      disabled={publishing || saving || !shop.canPublish}
                      onClick={() => void publishStorefront()}
                      title={
                        shop.canPublish
                          ? undefined
                          : t("storefrontNotEligible")
                      }
                      type="button"
                    >
                      {publishing
                        ? t("storefrontPublishing")
                        : t("storefrontPublish")}
                    </button>
                  ) : null}
                </div>
                {!shop.canPublish ? (
                  <p className="domain-help">{t("storefrontNotEligible")}</p>
                ) : null}
              </div>

              <form
                className="store-setup-card storefront-profile-form"
                onSubmit={saveDraft}
              >
                <div className="store-form-fields">
                  <div className="store-field">
                    <label htmlFor="storefront-display-name">
                      {t("storefrontDisplayName")}
                    </label>
                    <input
                      id="storefront-display-name"
                      maxLength={100}
                      minLength={2}
                      onChange={(event) =>
                        updateDraft({ displayName: event.target.value })
                      }
                      required
                      value={draft.displayName}
                    />
                  </div>
                  <div className="store-field">
                    <label htmlFor="storefront-theme">
                      {t("storefrontTheme")}
                    </label>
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
                  <div className="store-field">
                    <label htmlFor="storefront-contact-phone">
                      {t("storefrontContactPhone")}
                    </label>
                    <input
                      autoComplete="tel"
                      id="storefront-contact-phone"
                      maxLength={32}
                      onChange={(event) =>
                        updateDraft({ contactPhone: event.target.value })
                      }
                      value={draft.contactPhone}
                    />
                  </div>
                  <div className="store-field">
                    <label htmlFor="storefront-contact-email">
                      {t("storefrontContactEmail")}
                    </label>
                    <input
                      autoComplete="email"
                      id="storefront-contact-email"
                      maxLength={254}
                      onChange={(event) =>
                        updateDraft({ contactEmail: event.target.value })
                      }
                      type="email"
                      value={draft.contactEmail}
                    />
                  </div>
                  <div className="store-field">
                    <label htmlFor="storefront-contact-address">
                      {t("storefrontContactAddress")}
                    </label>
                    <input
                      autoComplete="street-address"
                      id="storefront-contact-address"
                      maxLength={300}
                      onChange={(event) =>
                        updateDraft({ contactAddress: event.target.value })
                      }
                      value={draft.contactAddress}
                    />
                  </div>
                  <div className="store-field storefront-checkbox-field">
                    <label htmlFor="storefront-catalog-visible">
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
                    <span className="field-help">
                      {t("storefrontCatalogVisibleHelp")}
                    </span>
                  </div>
                </div>

                <div className="store-field">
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
                      ).format(
                        new Date(Date.UTC(2024, 0, 7 + weekdayNumbers[day])),
                      );
                      return (
                        <div className="storefront-hours-row" key={day}>
                          <strong>{weekday}</strong>
                          <label>
                            <input
                              checked={entry !== null}
                              onChange={(event) =>
                                toggleDay(day, event.target.checked)
                              }
                              type="checkbox"
                            />
                            <span>{t("storefrontOpenDay")}</span>
                          </label>
                          <label>
                            <span>{t("storefrontOpens")}</span>
                            <input
                              disabled={entry === null}
                              onChange={(event) =>
                                updateHours(day, { open: event.target.value })
                              }
                              type="time"
                              value={entry?.open ?? "09:00"}
                            />
                          </label>
                          <label>
                            <span>{t("storefrontCloses")}</span>
                            <input
                              disabled={entry === null}
                              onChange={(event) =>
                                updateHours(day, { close: event.target.value })
                              }
                              type="time"
                              value={entry?.close ?? "21:00"}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="store-form-fields">
                  <div className="store-field">
                    <label htmlFor="storefront-delivery-policy">
                      {t("storefrontDeliveryPolicy")}
                    </label>
                    <textarea
                      id="storefront-delivery-policy"
                      maxLength={1000}
                      onChange={(event) =>
                        updateDraft({ deliveryPolicy: event.target.value })
                      }
                      rows={3}
                      value={draft.deliveryPolicy}
                    />
                  </div>
                  <div className="store-field">
                    <label htmlFor="storefront-return-policy">
                      {t("storefrontReturnPolicy")}
                    </label>
                    <textarea
                      id="storefront-return-policy"
                      maxLength={1000}
                      onChange={(event) =>
                        updateDraft({ returnPolicy: event.target.value })
                      }
                      rows={3}
                      value={draft.returnPolicy}
                    />
                  </div>
                  <div className="store-field">
                    <label htmlFor="storefront-privacy-policy">
                      {t("storefrontPrivacyPolicy")}
                    </label>
                    <textarea
                      id="storefront-privacy-policy"
                      maxLength={1000}
                      onChange={(event) =>
                        updateDraft({ privacyPolicy: event.target.value })
                      }
                      rows={3}
                      value={draft.privacyPolicy}
                    />
                  </div>
                </div>

                <fieldset className="storefront-links-fieldset">
                  <legend>{t("storefrontSocialLinks")}</legend>
                  {draft.socialLinks.map((link, index) => (
                    <div className="storefront-link-row" key={`link-${index}`}>
                      <label>
                        <span>{t("storefrontLinkLabel")}</span>
                        <input
                          maxLength={40}
                          onChange={(event) =>
                            updateSocialLink(index, { label: event.target.value })
                          }
                          value={link.label}
                        />
                      </label>
                      <label>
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
                      <button
                        className="secondary-button"
                        onClick={() =>
                          updateDraft({
                            socialLinks: draft.socialLinks.filter(
                              (_, linkIndex) => linkIndex !== index,
                            ),
                          })
                        }
                        type="button"
                      >
                        {t("storefrontRemoveLink")}
                      </button>
                    </div>
                  ))}
                  {draft.socialLinks.length < 5 ? (
                    <button
                      className="secondary-button"
                      onClick={() =>
                        updateDraft({
                          socialLinks: [
                            ...draft.socialLinks,
                            { label: "", url: "" },
                          ],
                        })
                      }
                      type="button"
                    >
                      {t("storefrontAddLink")}
                    </button>
                  ) : null}
                </fieldset>

                <div className="storefront-form-actions">
                  <button
                    className="primary-button"
                    disabled={saving || publishing || unpublishing}
                    type="submit"
                  >
                    {saving ? t("storefrontSavingDraft") : t("storefrontSaveDraft")}
                  </button>
                </div>
              </form>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
