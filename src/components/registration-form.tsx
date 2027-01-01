"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { appName } from "@/config/app";
import type { MessageKey } from "@/i18n/messages";

type RegistrationPhase = "details" | "verification";
type RequestError = {
  error?: {
    code?: string;
    fieldErrors?: { field: string; message: string }[];
  };
};
type RequestResult = {
  developmentCode?: string;
};

function messageForError(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "RATE_LIMITED":
      return t("verificationRateLimited");
    case "INTEGRATION_UNAVAILABLE":
      return t("verificationUnavailable");
    case "INVALID_VERIFICATION_CODE":
      return t("verificationCodeInvalid");
    case "VALIDATION_ERROR":
      return t("registrationCheckFields");
    default:
      return t("registrationRequestFailed");
  }
}

export function RegistrationForm() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [phase, setPhase] = useState<RegistrationPhase>("details");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [developmentCode, setDevelopmentCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function requestCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError("");
    setNotice("");

    if (password !== passwordConfirmation) {
      setError(t("passwordsDoNotMatch"));
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/signup", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, phone, password, locale }),
      });
      const result = (await response.json()) as RequestResult & RequestError;

      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }

      setDevelopmentCode(result.developmentCode ?? "");
      setCode("");
      setNotice(
        result.developmentCode
          ? t("verificationCodeSent")
          : t("verificationNoLocalCode"),
      );
      setPhase("verification");
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/api/v1/auth/verify-email", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = (await response.json()) as RequestResult & RequestError;

      if (!response.ok) {
        setError(messageForError(result.error?.code, t));
        return;
      }

      router.push("/settings/security");
      router.refresh();
    } catch {
      setError(t("networkRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section aria-labelledby="registration-title" className="auth-card">
        <Link className="auth-brand" href="/">
          <span aria-hidden="true" className="brand-mark">
            {appName.trim().charAt(0).toUpperCase() || "S"}
          </span>
          <span>{t("brand")}</span>
        </Link>

        <p className="eyebrow">{t("accountSetup")}</p>
        <h1 id="registration-title">
          {          phase === "details" ? t("registrationTitle") : t("verifyEmailTitle")}
        </h1>
        <p className="auth-intro">
          {phase === "details"
            ? t("registrationIntro")
            : t("verificationIntro")}
        </p>

        {phase === "details" ? (
          <form className="auth-form" onSubmit={requestCode}>
            <div className="store-field">
              <label htmlFor="account-email">{t("emailAddressLabel")}</label>
              <input
                autoComplete="email"
                autoFocus
                id="account-email"
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
              <span className="field-help">{t("emailPrimaryHelp")}</span>
            </div>

            <div className="store-field">
              <label htmlFor="account-phone">{t("phoneNumberOptionalLabel")}</label>
              <input
                autoComplete="tel"
                id="account-phone"
                inputMode="tel"
                maxLength={32}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="01XXXXXXXXX"
                value={phone}
              />
              <span className="field-help">{t("bangladeshPhoneHelp")}</span>
            </div>

            <div className="store-field">
              <label htmlFor="account-password">{t("passwordLabel")}</label>
              <input
                autoComplete="new-password"
                id="account-password"
                maxLength={128}
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
              <span className="field-help">{t("passwordPolicyHelp")}</span>
            </div>

            <div className="store-field">
              <label htmlFor="account-password-confirmation">
                {t("confirmPasswordLabel")}
              </label>
              <input
                autoComplete="new-password"
                id="account-password-confirmation"
                maxLength={128}
                minLength={12}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                required
                type="password"
                value={passwordConfirmation}
              />
            </div>

            {error && (
              <p aria-live="polite" className="form-error" role="alert">
                {error}
              </p>
            )}

            <button className="primary-button" disabled={busy} type="submit">
              {busy ? t("sendingVerificationCode") : t("continueToVerification")}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={verifyCode}>
            <p className="auth-phone-summary">{email}</p>
            <div className="store-field">
              <label htmlFor="phone-verification-code">
                {t("verificationCodeLabel")}
              </label>
              <input
                autoComplete="one-time-code"
                autoFocus
                id="phone-verification-code"
                inputMode="numeric"
                maxLength={6}
                minLength={6}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                pattern="[0-9]{6}"
                required
                value={code}
              />
            </div>

            {notice && <p className="auth-notice">{notice}</p>}
            {developmentCode && (
              <div className="auth-development-code">
                <span>{t("developmentVerificationCode")}</span>
                <strong aria-label={t("developmentVerificationCode")}>
                  {developmentCode}
                </strong>
                <small>{t("developmentCodeWarning")}</small>
              </div>
            )}

            {error && (
              <p aria-live="polite" className="form-error" role="alert">
                {error}
              </p>
            )}

            <button className="primary-button" disabled={busy} type="submit">
              {busy ? t("verifyingEmail") : t("verifyEmailButton")}
            </button>
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => void requestCode()}
              type="button"
            >
              {t("resendVerificationCode")}
            </button>
          </form>
        )}

        <p className="auth-footnote">
          {t("loginNotAvailableYet")} <Link href="/login">{t("signInButton")}</Link>
        </p>
      </section>
    </main>
  );
}
