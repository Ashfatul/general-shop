import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { getAvailableDemoRoles } from "@/server/auth/demo-accounts";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <LoginForm demoRoles={getAvailableDemoRoles()} />
  );
}
