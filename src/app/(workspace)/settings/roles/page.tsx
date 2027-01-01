import { redirect } from "next/navigation";
import { ShopRoleEditor } from "@/components/shop-role-editor";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function ShopRolesPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const shops = session.user.stores
    .filter(({ role }) => role === "Owner")
    .map(({ id, name }) => ({ id, name }));

  return <ShopRoleEditor shops={shops} />;
}
