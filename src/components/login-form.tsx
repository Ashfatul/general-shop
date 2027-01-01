"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";

type RequestError = {
  error?: {
    code?: string;
  };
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

export function LoginForm() {
  const router = useRouter();
  const { t } = useLocale();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const result = (await response.json()) as RequestError;

      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }

      router.push("/onboarding");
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
          <span aria-hidden="true" className="brand-mark">G</span>
          <span>{t("brand")}</span>
        </Link>
        <p className="eyebrow">{t("accountSetup")}</p>
        <h1 id="login-title">{t("loginTitle")}</h1>
        <p className="auth-intro">{t("loginIntro")}</p>

        <form className="auth-form" onSubmit={submit}>
          <div className="store-field">
            <label htmlFor="login-phone">{t("phoneNumberLabel")}</label>
            <input
              autoComplete="tel"
              autoFocus
              id="login-phone"
              inputMode="tel"
              maxLength={32}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="01XXXXXXXXX"
              required
              value={phone}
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
          {t("needAccount")} <Link href="/register">{t("registerNow")}</Link>
        </p>
      </section>
    </main>
  );
}
