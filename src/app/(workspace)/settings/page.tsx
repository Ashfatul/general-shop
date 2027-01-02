import { redirect } from "next/navigation";
import { ShopSettingsManager } from "@/components/shop-settings-manager";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const shops = session.user.stores.map(({ id, name, currency }) => ({
    id,
    name,
    currency,
  }));

  return <ShopSettingsManager shops={shops} />;
}
