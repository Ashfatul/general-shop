"use client";

import { useLocale } from "@/components/locale-provider";

type PublicStore = {
  name: string;
  story: string | null;
  currency: string;
  locale: string;
  contactPhone: string | null;
  address: string | null;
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

  return (
    <main className="public-storefront">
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
        </div>
      </header>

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
    </main>
  );
}
