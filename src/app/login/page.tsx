import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getAvailableDemoRoles } from "@/server/auth/demo-accounts";
import { getCurrentSession } from "@/server/auth/session";
import { needsSystemSetup } from "@/server/system/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage() {
  if (await needsSystemSetup()) {
    redirect("/setup");
  }
  const session = await getCurrentSession();
  if (session && !(session.user.hasTotp && !session.mfaVerifiedAt)) {
    redirect("/dashboard");
  }
  return (
    <LoginForm
      demoRoles={getAvailableDemoRoles()}
      initialMfaRequired={Boolean(session)}
    />
  );
}
