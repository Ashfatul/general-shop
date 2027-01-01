"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { appName } from "@/config/app";
import type { MessageKey } from "@/i18n/messages";

type RequestError = {
  error?: {
    code?: string;
  };
};
type LoginResponse = RequestError & { mfaRequired?: boolean };

type DemoRole = "super_admin" | "shop_owner" | "customer" | "staff";
const demoRoleLabels: Record<DemoRole, MessageKey> = {
  super_admin: "demoSuperAdmin",
  shop_owner: "demoShopOwner",
  customer: "demoCustomer",
  staff: "demoStaff",
};

function messageForError(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "RATE_LIMITED":
      return t("loginRateLimited");
    case "VALIDATION_ERROR":
      return t("loginCheckFields");
    case "FORBIDDEN":
      return t("loginRequestFailed");
    case "INVALID_CREDENTIALS":
      return t("loginInvalidCredentials");
    default:
      return t("loginRequestFailed");
  }
}

export function LoginForm({
  demoRoles,
}: {
  demoRoles: DemoRole[];
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loginAsDemo(role: DemoRole) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/demo-login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const result = (await response.json()) as RequestError;

      if (!response.ok) {
        setError(
          result.error?.code === "DEMO_UNAVAILABLE"
            ? t("demoLoginFailed")
            : messageForError(result.error?.code, t),
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = (await response.json()) as LoginResponse;

      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }

      router.push(result.mfaRequired ? "/settings/security" : "/onboarding");
      router.refresh();
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section aria-labelledby="login-title" className="auth-card">
        <Link className="auth-brand" href="/">
          <span aria-hidden="true" className="brand-mark">
            {appName.trim().charAt(0).toUpperCase() || "S"}
          </span>
          <span>{t("brand")}</span>
        </Link>
        <p className="eyebrow">{t("accountSetup")}</p>
        <h1 id="login-title">{t("loginTitle")}</h1>
        <p className="auth-intro">{t("loginIntro")}</p>

        <form className="auth-form" onSubmit={submit}>
          <div className="store-field">
            <label htmlFor="login-email">{t("emailAddressLabel")}</label>
            <input
              autoComplete="email"
              autoFocus
              id="login-email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </div>
          <div className="store-field">
            <label htmlFor="login-password">{t("passwordLabel")}</label>
            <input
              autoComplete="current-password"
              id="login-password"
              maxLength={128}
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </div>
          {error && <p aria-live="polite" className="form-error" role="alert">{error}</p>}
          <button className="primary-button" disabled={busy} type="submit">
            {busy ? t("signingIn") : t("signInButton")}
          </button>
        </form>

        <p className="auth-footnote">
          <Link href="/forgot-password">{t("forgotPassword")}</Link>
        </p>

        {demoRoles.length > 0 && (
          <section aria-label={t("demoAccount")} className="demo-login-section">
            <h2>{t("demoAccount")}</h2>
            <div className="demo-login-grid">
              {demoRoles.map((role) => (
                <button
                  className="secondary-button"
                  disabled={busy}
                  key={role}
                  onClick={() => void loginAsDemo(role)}
                  type="button"
                >
                  {t(demoRoleLabels[role])}
                </button>
              ))}
            </div>
          </section>
        )}

        <p className="auth-footnote">
          {t("needAccount")} <Link href="/register">{t("registerNow")}</Link>
        </p>
      </section>
    </main>
  );
}
