import { notFound, redirect } from "next/navigation";
import { BillingManager } from "@/components/billing-manager";
import { CategoriesManager } from "@/components/categories-manager";
import { Dashboard } from "@/components/dashboard";
import { StaffManager } from "@/components/staff-manager";
import { CustomersManager } from "@/components/customers-manager";
import { InventoryManager } from "@/components/inventory-manager";
import { OrdersManager } from "@/components/orders-manager";
import { PointOfSaleManager } from "@/components/point-of-sale-manager";
import { ProductCatalogManager } from "@/components/product-catalog-manager";
import { PurchasesManager } from "@/components/purchases-manager";
import { ReportsManager } from "@/components/reports-manager";
import { ShopSettingsManager } from "@/components/shop-settings-manager";
import { isSectionId, sectionIds } from "@/lib/sections";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";

type SectionPageProps = {
  params: Promise<{ section: string }>;
};

export function generateStaticParams() {
  return sectionIds.map((section) => ({ section }));
}

export default async function SectionPage({ params }: SectionPageProps) {
  const { section } = await params;

  if (!isSectionId(section)) {
    notFound();
  }

  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (sessionRequiresMfa(session)) {
    redirect("/login?step=totp");
  }

  const shops = session.user.stores.map(({ id, name, currency }) => ({
    id,
    name,
    currency,
  }));

  switch (section) {
    case "dashboard":
      return <Dashboard />;
    case "categories":
      return <CategoriesManager shops={shops} />;
    case "staff":
      return <StaffManager shops={shops} />;
    case "products":
      return <ProductCatalogManager shops={shops} />;
    case "inventory":
      return <InventoryManager shops={shops} />;
    case "sell":
      return <PointOfSaleManager shops={shops} />;
    case "orders":
      return <OrdersManager shops={shops} />;
    case "reports":
      return <ReportsManager shops={shops} />;
    case "customers":
      return <CustomersManager shops={shops} />;
    case "purchases":
      return <PurchasesManager shops={shops} />;
    case "billing":
      return <BillingManager shops={shops} />;
    case "settings":
      return <ShopSettingsManager shops={shops} />;
    default:
      notFound();
  }
}
