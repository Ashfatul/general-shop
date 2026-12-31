"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Icon } from "@/components/icon";
import type { MessageKey } from "@/i18n/messages";
import type { SectionId } from "@/lib/sections";

const sectionTitles: Record<SectionId, MessageKey> = {
  sell: "sell",
  orders: "orders",
  products: "products",
  inventory: "inventory",
  customers: "customers",
  purchases: "purchases",
  reports: "reports",
  storefront: "storefront",
  billing: "billing",
  settings: "settings",
};

const sectionDescriptions: Record<SectionId, MessageKey> = {
  sell: "moduleDescription",
  orders: "moduleDescription",
  products: "moduleDescription",
  inventory: "moduleDescription",
  customers: "moduleDescription",
  purchases: "moduleDescription",
  reports: "moduleDescription",
  storefront: "storefrontDescription",
  billing: "billingDescription",
  settings: "settingsDescription",
};

export function ModulePlaceholder({ section }: { section: SectionId }) {
  const { t } = useLocale();

  return (
    <main className="module-page">
      <p className="eyebrow">{t("overview")}</p>
      <h1>{t(sectionTitles[section])}</h1>
      <section className="module-empty-state">
        <span aria-hidden="true" className="module-icon">
          <Icon name="spark" />
        </span>
        <h2>{t("sectionPlaceholderTitle")}</h2>
        <p>{t("sectionPlaceholderText")}</p>
        <p className="module-note">{t(sectionDescriptions[section])}</p>
        <Link className="primary-link" href="/">
          {t("backHome")}
          <Icon name="arrow" />
        </Link>
      </section>
    </main>
  );
}
