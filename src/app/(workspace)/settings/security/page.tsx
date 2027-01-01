import { redirect } from "next/navigation";
import { SecuritySettings } from "@/components/security-settings";
import { getPrismaClient } from "@/server/db/client";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const credential = await getPrismaClient().credential.findUnique({
    where: { userId: session.user.id },
    select: { disabledAt: true },
  });

  return <SecuritySettings canChangePassword={Boolean(credential && !credential.disabledAt)} />;
}
