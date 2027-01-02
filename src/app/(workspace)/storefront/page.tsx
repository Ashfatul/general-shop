import { redirect } from "next/navigation";
import { ShopDomainManager } from "@/components/shop-domain-manager";
import { StorefrontProfileManager } from "@/components/storefront-profile-manager";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function StorefrontSettingsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (sessionRequiresMfa(session)) {
    redirect("/login?step=totp");
  }

  const stores = session.user.stores.map(({ id, name }) => ({ id, name }));

  return (
    <main className="storefront-settings-page">
      <StorefrontProfileManager stores={stores} />
      <ShopDomainManager stores={stores} />
    </main>
  );
}
