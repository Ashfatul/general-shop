import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegistrationForm } from "@/components/registration-form";
import { getCurrentSession } from "@/server/auth/session";
import { needsSystemSetup } from "@/server/system/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an account",
};

export default async function RegisterPage() {
  if (await needsSystemSetup()) {
    redirect("/setup");
  }
  const session = await getCurrentSession();
  if (session) {
    redirect(session.user.hasTotp && !session.mfaVerifiedAt ? "/login?step=totp" : "/dashboard");
  }
  return <RegistrationForm />;
}
