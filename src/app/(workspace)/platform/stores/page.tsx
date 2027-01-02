import { redirect } from "next/navigation";
import { PlatformRole } from "@/generated/prisma/client";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";
import { PlatformStoreManager } from "@/components/platform-store-manager";

export const dynamic = "force-dynamic";

export default async function PlatformStoresPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (sessionRequiresMfa(session)) {
    redirect("/login?step=totp");
  }
  if (!session.user.platformRoles.includes(PlatformRole.SUPER_ADMIN)) {
    redirect("/dashboard");
  }
  return <PlatformStoreManager />;
}
