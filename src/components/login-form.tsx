"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import { appName } from "@/config/app";
import { Button, InlineNotice, OtpInput, PasswordInput } from "@/components/ui";
import type { MessageKey } from "@/i18n/messages";

type RequestError = {
  error?: { code?: string; message?: string };
  mfaRequired?: boolean;
};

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
    case "INVALID_CODE":
      return t("totpInvalidCode");
    case "TOTP_NOT_ENROLLED":
      return t("totpNotEnrolled");
    default:
      return t("loginRequestFailed");
  }
}

export function LoginForm({
  demoRoles,
  initialMfaRequired = false,
}: {
  demoRoles: DemoRole[];
  initialMfaRequired?: boolean;
}) {
  const router = useRouter();
  const { locale, t } = useLocale();
  const isBn = locale === "bn";
  const [step, setStep] = useState<"credentials" | "totp">(
    initialMfaRequired ? "totp" : "credentials",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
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
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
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
      const result = (await response.json()) as RequestError;
      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }
      if (result.mfaRequired) {
        setCode("");
        setStep("totp");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function switchAccount() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // The protected-route guard still blocks unverified sessions.
    }
    setStep("credentials");
    setCode("");
    setPassword("");
    setBusy(false);
  }

  async function verifyTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.replace(/\D/g, "").length !== 6) {
      setError(isBn ? "৬ সংখ্যার কোড লিখুন।" : "Enter the six-digit code.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/totp/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as RequestError;
      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }
      router.push("/dashboard");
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
            <Icon name="store" />
          </span>
          <span>{t("brand") || appName}</span>
        </Link>

        {step === "credentials" ? (
          <>
            <p className="eyebrow">{t("accountSetup")}</p>
            <h1 id="login-title">{t("loginTitle")}</h1>
            <p className="auth-intro">{t("loginIntro")}</p>

            <form className="auth-form" onSubmit={submitCredentials}>
              <div className="field">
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
              <PasswordInput
                autoComplete="current-password"
                label={t("passwordLabel")}
                maxLength={128}
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                toggleLabels={{
                  show: isBn ? "পাসওয়ার্ড দেখুন" : "Show password",
                  hide: isBn ? "পাসওয়ার্ড লুকান" : "Hide password",
                }}
                value={password}
              />
              {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
              <Button busy={busy} type="submit">
                {busy ? t("signingIn") : t("signInButton")}
              </Button>
            </form>

            <p className="auth-footnote">
              <Link href="/forgot-password">{t("forgotPassword")}</Link>
            </p>

            {demoRoles.length > 0 ? (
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
            ) : null}

            <p className="auth-footnote">
              {t("needAccount")} <Link href="/register">{t("registerNow")}</Link>
            </p>
          </>
        ) : (
          <form className="auth-form" onSubmit={verifyTotp}>
            <span className="auth-step-icon">
              <Icon name="shield" />
            </span>
            <p className="eyebrow">{isBn ? "দুই-স্তরের নিরাপত্তা" : "Two-factor authentication"}</p>
            <h1 id="login-title">
              {isBn ? "অথেন্টিকেটর কোড লিখুন" : "Enter your authenticator code"}
            </h1>
            <p className="auth-intro">
              {isBn
                ? "আপনার অ্যাপ থেকে ৬ সংখ্যার কোডটি লিখুন অথবা রিকভারি কোড ব্যবহার করুন।"
                : "Enter the 6-digit code from your authenticator app. You can also use a recovery code."}
            </p>
            <OtpInput
              autoFocus
              disabled={busy}
              label={isBn ? "ভেরিফিকেশন কোড" : "Verification code"}
              onChange={(value) => {
                setError("");
                setCode(value);
              }}
              value={code.slice(0, 6)}
            />
            <input
              aria-label={isBn ? "রিকভারি কোড" : "Recovery code"}
              className="recovery-code-input"
              onChange={(event) => {
                setError("");
                setCode(event.target.value.toUpperCase());
              }}
              placeholder={isBn ? "অথবা রিকভারি কোড" : "Or enter a recovery code"}
              value={code.length > 6 ? code : ""}
            />
            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
            <Button busy={busy} icon="shield" type="submit">
              {busy ? t("totpVerifying") : t("totpVerifyButton")}
            </Button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void switchAccount()}
              type="button"
            >
              {isBn ? "← অন্য অ্যাকাউন্টে সাইন ইন" : "← Sign in with another account"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
