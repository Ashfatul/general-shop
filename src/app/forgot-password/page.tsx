import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PasswordResetForm } from "@/components/password-reset-form";
import { getCurrentSession } from "@/server/auth/session";
import { needsSystemSetup } from "@/server/system/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset password",
};

export default async function ForgotPasswordPage() {
  if (await needsSystemSetup()) {
    redirect("/setup");
  }
  const session = await getCurrentSession();
  if (session) {
    redirect(session.user.hasTotp && !session.mfaVerifiedAt ? "/login?step=totp" : "/dashboard");
  }
  return <PasswordResetForm />;
}
