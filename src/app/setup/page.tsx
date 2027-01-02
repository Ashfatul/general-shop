import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetupWizard } from "@/components/setup-wizard";
import { needsSystemSetup } from "@/server/system/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "System setup",
};

export default async function SetupPage() {
  if (!(await needsSystemSetup())) {
    redirect("/login");
  }
  return <SetupWizard />;
}
