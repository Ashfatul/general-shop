"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Button,
  InlineNotice,
  OtpInput,
  PasswordInput,
} from "@/components/ui";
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
  const isBn = locale === "bn";
  const [phase, setPhase] = useState<RegistrationPhase>("details");
  const [name, setName] = useState("");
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
        body: JSON.stringify({
          name: name.trim() || undefined,
          email,
          phone,
          password,
          locale,
        }),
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
    if (code.length !== 6) {
      setError(
        isBn
          ? "ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।"
          : "Enter the 6-digit code sent to your email.",
      );
      return;
    }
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

      router.push("/settings?tab=security");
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
          {phase === "details" ? t("registrationTitle") : t("verifyEmailTitle")}
        </h1>
        <p className="auth-intro">
          {phase === "details" ? t("registrationIntro") : t("verificationIntro")}
        </p>

        {phase === "details" ? (
          <form className="auth-form" onSubmit={requestCode}>
            <div className="field">
              <label htmlFor="account-name">
                {isBn ? "পূর্ণ নাম" : "Full name"}
              </label>
              <input
                autoComplete="name"
                autoFocus
                id="account-name"
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
                placeholder={isBn ? "আপনার নাম" : "Your name"}
                value={name}
              />
            </div>

            <div className="field">
              <label htmlFor="account-email">{t("emailAddressLabel")}</label>
              <input
                autoComplete="email"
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

            <div className="field">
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

            <PasswordInput
              autoComplete="new-password"
              id="account-password"
              label={t("passwordLabel")}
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
            <span className="field-help auth-field-help">{t("passwordPolicyHelp")}</span>

            <PasswordInput
              autoComplete="new-password"
              id="account-password-confirmation"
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

            <Button busy={busy} icon="arrow" type="submit">
              {busy ? t("sendingVerificationCode") : t("continueToVerification")}
            </Button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={verifyCode}>
            <div className="auth-email-summary">
              <Icon name="mail" />
              <span>{email}</span>
            </div>
            <div className="field">
              <label htmlFor="phone-verification-code">
                {t("verificationCodeLabel")}
              </label>
              <OtpInput
                autoFocus
                disabled={busy}
                id="phone-verification-code"
                label={t("verificationCodeLabel")}
                onChange={setCode}
                value={code}
              />
            </div>

            {notice ? <InlineNotice>{notice}</InlineNotice> : null}
            {developmentCode ? (
              <div className="auth-development-code">
                <span>{t("developmentVerificationCode")}</span>
                <strong aria-label={t("developmentVerificationCode")}>
                  {developmentCode}
                </strong>
                <small>{t("developmentCodeWarning")}</small>
              </div>
            ) : null}

            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}

            <Button busy={busy} icon="check" type="submit">
              {busy ? t("verifyingEmail") : t("verifyEmailButton")}
            </Button>
            <Button
              disabled={busy}
              icon="refresh"
              onClick={() => void requestCode()}
              type="button"
              variant="secondary"
            >
              {t("resendVerificationCode")}
            </Button>
          </form>
        )}

        <p className="auth-footnote">
          {t("loginNotAvailableYet")} <Link href="/login">{t("signInButton")}</Link>
        </p>
      </section>
    </main>
  );
}
