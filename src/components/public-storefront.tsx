"use client";

import { useLocale } from "@/components/locale-provider";

type PublicStore = {
  name: string;
  story: string | null;
  currency: string;
  locale: string;
  contactPhone: string | null;
  contactEmail: string | null;
  address: string | null;
  hours: { day: number; closed: boolean; open: string; close: string }[];
  deliveryPolicy: string | null;
  returnPolicy: string | null;
  privacyPolicy: string | null;
  socialLinks: { label: string; url: string }[];
  themeToken: "default" | "emerald" | "amber";
  catalogVisible: boolean;
  products: {
    id: string;
    name: string;
    nameBn: string | null;
    description: string | null;
    category: { name: string } | null;
    variants: {
      id: string;
      label: string;
      unit: string;
      sellingPriceMinor: string;
    }[];
  }[];
};

export function PublicStorefront({
  store,
  systemHomeUrl,
}: {
  store: PublicStore;
  systemHomeUrl: string;
}) {
  const { locale, setLocale, t } = useLocale();
  const nextLocale = locale === "en" ? "bn" : "en";
  const numberLocale =
    locale === "bn" ? "bn-BD" : store.locale === "bn" ? "bn-BD" : "en-BD";

  function formatPrice(minorAmount: string) {
    const amount = Number(BigInt(minorAmount)) / 100;
    return new Intl.NumberFormat(numberLocale, {
      style: "currency",
      currency: store.currency,
    }).format(amount);
  }

  const hasOpenHours = store.hours.some((entry) => !entry.closed);
  const hasPolicies = Boolean(
    store.deliveryPolicy || store.returnPolicy || store.privacyPolicy,
  );

  function weekdayLabel(weekday: number) {
    return new Intl.DateTimeFormat(numberLocale, {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(2024, 0, 7 + weekday)));
  }

  function formatTime(value: string) {
    const [hours, minutes] = value.split(":").map(Number);
    return new Intl.DateTimeFormat(numberLocale, {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "UTC",
    }).format(new Date(Date.UTC(2024, 0, 7, hours, minutes)));
  }

  return (
    <main className={`public-storefront theme-${store.themeToken}`}>
      <header className="public-storefront-header">
        <div className="public-storefront-topline">
          <a href={systemHomeUrl} className="storefront-platform-link">
            {t("backToPlatform")}
          </a>
          <button
            aria-label={`${t("language")}: ${nextLocale === "bn" ? "বাংলা" : "English"}`}
            className="language-button"
            onClick={() => setLocale(nextLocale)}
            type="button"
          >
            {nextLocale === "bn" ? "বাংলা" : "English"}
          </button>
        </div>
        <h1>{store.name}</h1>
        {store.story ? <p>{store.story}</p> : null}
        <div className="public-store-contact">
          {store.address ? <span>{store.address}</span> : null}
          {store.contactPhone ? (
            <a href={`tel:${store.contactPhone}`}>{store.contactPhone}</a>
          ) : null}
          {store.contactEmail ? (
            <a href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a>
          ) : null}
        </div>
        {store.socialLinks.length > 0 ? (
          <div className="public-store-links">
            {store.socialLinks.map((link, index) => (
              <a
                href={link.url}
                key={`${link.label}-${link.url}-${index}`}
                rel="noreferrer noopener"
                target="_blank"
              >
                {link.label}
              </a>
            ))}
          </div>
        ) : null}
      </header>

      {hasOpenHours || hasPolicies ? (
        <section
          aria-labelledby="public-store-info-title"
          className="public-store-info"
        >
          <div className="public-products-heading">
            <p className="eyebrow">{t("publicStoreInfoEyebrow")}</p>
            <h2 id="public-store-info-title">{t("publicStoreInfoTitle")}</h2>
          </div>
          <div className="public-store-info-grid">
            {hasOpenHours ? (
              <div>
                <h3>{t("publicHoursTitle")}</h3>
                <dl className="public-hours-list">
                  {store.hours.map((entry) => (
                    <div key={entry.day}>
                      <dt>{weekdayLabel(entry.day)}</dt>
                      <dd>
                        {entry.closed
                          ? t("publicClosed")
                          : `${formatTime(entry.open)} – ${formatTime(entry.close)}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {hasPolicies ? (
              <div>
                <h3>{t("publicPoliciesTitle")}</h3>
                {store.deliveryPolicy ? (
                  <p>
                    <strong>{t("publicDeliveryPolicy")}:</strong>{" "}
                    {store.deliveryPolicy}
                  </p>
                ) : null}
                {store.returnPolicy ? (
                  <p>
                    <strong>{t("publicReturnPolicy")}:</strong>{" "}
                    {store.returnPolicy}
                  </p>
                ) : null}
                {store.privacyPolicy ? (
                  <p>
                    <strong>{t("publicPrivacyPolicy")}:</strong>{" "}
                    {store.privacyPolicy}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {store.catalogVisible ? (
        <section aria-labelledby="public-products-title">
          <div className="public-products-heading">
            <p className="eyebrow">{t("storefrontCatalogEyebrow")}</p>
            <h2 id="public-products-title">{t("publicProductsTitle")}</h2>
          </div>
          {store.products.length > 0 ? (
            <ul className="public-product-grid">
              {store.products.map((product) => (
                <li className="public-product-card" key={product.id}>
                  <div>
                    {product.category ? (
                      <span className="public-product-category">
                        {product.category.name}
                      </span>
                    ) : null}
                    <h3>
                      {locale === "bn" && product.nameBn
                        ? product.nameBn
                        : product.name}
                    </h3>
                    {product.description ? <p>{product.description}</p> : null}
                  </div>
                  <ul className="public-product-variants">
                    {product.variants.map((variant) => (
                      <li key={variant.id}>
                        <span>
                          {variant.label} · {variant.unit}
                        </span>
                        <strong>{formatPrice(variant.sellingPriceMinor)}</strong>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="public-product-empty">{t("publicProductsEmpty")}</p>
          )}
        </section>
      ) : null}
    </main>
  );
}
