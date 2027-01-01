import { redirect } from "next/navigation";
import { ShopDomainManager } from "@/components/shop-domain-manager";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function StorefrontSettingsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const stores = session.user.stores.map(({ id, name }) => ({ id, name }));

  return <ShopDomainManager stores={stores} />;
}
