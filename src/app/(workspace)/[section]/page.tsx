import { notFound, redirect } from "next/navigation";
import { DemoWorkspacePage } from "@/components/demo-workspace-page";
import { InventoryManager } from "@/components/inventory-manager";
import { OrdersManager } from "@/components/orders-manager";
import { PointOfSaleManager } from "@/components/point-of-sale-manager";
import { ProductCatalogManager } from "@/components/product-catalog-manager";
import { ReportsManager } from "@/components/reports-manager";
import { isDemoSection, isSectionId, sectionIds } from "@/lib/sections";
import { getCurrentSession } from "@/server/auth/session";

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

  if (section === "products") {
    const session = await getCurrentSession();
    if (!session) {
      redirect("/login");
    }

    const shops = session.user.stores.map(({ id, name, currency }) => ({
      id,
      name,
      currency,
    }));
    return <ProductCatalogManager shops={shops} />;
  }

  if (section === "inventory") {
    const session = await getCurrentSession();
    if (!session) {
      redirect("/login");
    }

    const shops = session.user.stores.map(({ id, name }) => ({ id, name }));
    return <InventoryManager shops={shops} />;
  }

  if (section === "sell") {
    const session = await getCurrentSession();
    if (!session) {
      redirect("/login");
    }

    const shops = session.user.stores.map(({ id, name }) => ({ id, name }));
    return <PointOfSaleManager shops={shops} />;
  }

  if (section === "orders") {
    const session = await getCurrentSession();
    if (!session) {
      redirect("/login");
    }

    const shops = session.user.stores.map(({ id, name, currency }) => ({
      id,
      name,
      currency,
    }));
    return <OrdersManager shops={shops} />;
  }

  if (section === "reports") {
    const session = await getCurrentSession();
    if (!session) {
      redirect("/login");
    }

    const shops = session.user.stores.map(({ id, name, currency }) => ({
      id,
      name,
      currency,
    }));
    return <ReportsManager shops={shops} />;
  }

  if (isDemoSection(section)) {
    return <DemoWorkspacePage section={section} />;
  }

  notFound();
}
