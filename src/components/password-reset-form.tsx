"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import {
  Button,
  InlineNotice,
  PasswordInput,
} from "@/components/ui";
import type { MessageKey } from "@/i18n/messages";

type Phase = "request" | "confirm";
type ApiResponse = {
  developmentToken?: string;
  error?: { code?: string };
};

function messageForCode(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "INTEGRATION_UNAVAILABLE":
      return t("passwordRecoveryUnavailable");
    case "RATE_LIMITED":
      return t("passwordResetRateLimited");
    case "INVALID_RESET_TOKEN":
      return t("passwordResetInvalid");
    case "INVALID_CREDENTIALS":
      return t("passwordChangeInvalid");
    default:
      return t("passwordResetRequestFailed");
  }
}

export function PasswordResetForm() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const isBn = locale === "bn";
  const [phase, setPhase] = useState<Phase>("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/auth/password-reset/request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setError(messageForCode(result.error?.code, t));
        return;
      }
      setToken(result.developmentToken ?? "");
      setNotice(t("passwordResetRequestNotice"));
      setPhase("confirm");
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password !== passwordConfirmation) {
      setError(t("passwordsDoNotMatch"));
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, password }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setError(messageForCode(result.error?.code, t));
        return;
      }
      setNotice(t("passwordResetComplete"));
      router.replace("/login");
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section aria-labelledby="password-reset-title" className="auth-card">
        <p className="eyebrow">{t("accountSetup")}</p>
        <h1 id="password-reset-title">{t("passwordResetTitle")}</h1>
        <p className="auth-intro">{t("passwordResetIntro")}</p>

        {phase === "request" ? (
          <form className="auth-form" onSubmit={requestReset}>
            <div className="field">
              <label htmlFor="reset-email">{t("emailAddressLabel")}</label>
              <input
                autoComplete="email"
                autoFocus
                id="reset-email"
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
            <Button busy={busy} icon="mail" type="submit">
              {busy ? t("totpVerifying") : t("passwordResetRequestButton")}
            </Button>
          </form>
        ) : (
          <>
            {notice ? <InlineNotice>{notice}</InlineNotice> : null}
            <form className="auth-form" onSubmit={confirmReset}>
              <div className="field">
                <label htmlFor="reset-token">{t("passwordResetTokenLabel")}</label>
                <input
                  autoComplete="one-time-code"
                  autoFocus
                  id="reset-token"
                  maxLength={64}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder={isBn ? "রিসেট কোড লিখুন" : "Enter reset code"}
                  required
                  value={token}
                />
              </div>
              <PasswordInput
                autoComplete="new-password"
                id="reset-password"
                label={t("passwordChangeNewLabel")}
                maxLength={128}
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                toggleLabels={{
                  show: isBn ? "দেখান" : "Show password",
                  hide: isBn ? "লুকান" : "Hide password",
                }}
                value={password}
              />
              <PasswordInput
                autoComplete="new-password"
                id="reset-password-confirm"
                label={t("confirmPasswordLabel")}
                maxLength={128}
                minLength={12}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                required
                toggleLabels={{
                  show: isBn ? "দেখান" : "Show password",
                  hide: isBn ? "লুকান" : "Hide password",
                }}
                value={passwordConfirmation}
              />
              {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
              <Button busy={busy} icon="lock" type="submit">
                {busy ? t("totpVerifying") : t("passwordResetSubmit")}
              </Button>
            </form>
          </>
        )}

        <p className="auth-footnote">
          <Link href="/login">{t("signInButton")}</Link>
        </p>
      </section>
    </main>
  );
}
