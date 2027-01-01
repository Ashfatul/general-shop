"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { PasswordChangeForm } from "@/components/password-change-form";
import type { MessageKey } from "@/i18n/messages";

type SecurityStatus = {
  enabled: boolean;
  enrollmentPending: boolean;
  recoveryCodesRemaining: number;
  mfaVerifiedAt: string | null;
  hasStores: boolean;
};

type ApiResponse = {
  secret?: string;
  status?: SecurityStatus;
  recoveryCodes?: string[];
  recoveryCodesRemaining?: number;
  mfaVerifiedAt?: string;
  error?: { code?: string };
};

function messageForCode(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "INVALID_CODE":
      return t("totpInvalidCode");
    case "RATE_LIMITED":
      return t("totpRateLimited");
    case "INTEGRATION_UNAVAILABLE":
      return t("totpConfigUnavailable");
    case "TOTP_ALREADY_ENABLED":
      return t("totpAlreadyEnabled");
    case "TOTP_NOT_ENROLLED":
      return t("totpNotEnrolled");
    default:
      return t("totpRequestFailed");
  }
}

export function SecuritySettings({
  canChangePassword,
}: {
  canChangePassword: boolean;
}) {
  const { t } = useLocale();
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadStatus() {
      try {
        const response = await fetch("/api/v1/auth/totp", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result = (await response.json()) as ApiResponse & SecurityStatus;
        if (!response.ok) {
          setError(messageForCode(result.error?.code, t));
          return;
        }
        setStatus(result);
      } catch {
        if (!controller.signal.aborted) {
          setError(t("totpRequestFailed"));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadStatus();
    return () => controller.abort();
  }, [t]);

  async function startEnrollment() {
    setSaving(true);
    setError("");
    setNotice("");
    setCode("");
    setRecoveryCodes([]);
    try {
      const response = await fetch("/api/v1/auth/totp", {
        method: "POST",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.secret) {
        setError(messageForCode(result.error?.code, t));
        return;
      }
      setSecret(result.secret);
      setStatus((current) =>
        current ? { ...current, enrollmentPending: true } : current,
      );
    } catch {
      setError(t("totpRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/auth/totp/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.mfaVerifiedAt) {
        setError(messageForCode(result.error?.code, t));
        return;
      }

      setSecret("");
      setCode("");
      setStatus((current) =>
        current
          ? {
              ...current,
              enabled: true,
              enrollmentPending: false,
              recoveryCodesRemaining:
                result.recoveryCodesRemaining ?? current.recoveryCodesRemaining,
              mfaVerifiedAt: result.mfaVerifiedAt ?? null,
            }
          : current,
      );
      setRecoveryCodes(result.recoveryCodes ?? []);
      setNotice(t("totpVerified"));
    } catch {
      setError(t("totpRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  const needsVerification = Boolean(
    status?.enabled && !status.mfaVerifiedAt,
  );
  const canVerifyEnrollment = Boolean(secret);

  return (
    <main className="module-page role-admin-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("settings")}</p>
          <h1>{t("totpSecurityTitle")}</h1>
          <p className="page-intro">{t("totpSecurityIntro")}</p>
        </div>
      </div>

      <section className="store-setup-card">
        {loading ? (
          <p role="status">{t("checkingAccount")}</p>
        ) : (
          <>
            {error && (
              <p aria-live="polite" className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p aria-live="polite" className="auth-notice" role="status">
                {notice}
              </p>
            )}

            {!status?.enabled && (
              <div className="role-section-heading">
                <div>
                  <h2>{t("twoFactorRequiredTitle")}</h2>
                  <p>
                    {status?.enrollmentPending
                      ? t("totpEnrollmentPending")
                      : t("totpNotEnabled")}
                  </p>
                </div>
                <button
                  className="primary-button"
                  disabled={saving}
                  onClick={() => void startEnrollment()}
                  type="button"
                >
                  {saving ? t("totpVerifying") : t("totpStartEnrollment")}
                </button>
              </div>
            )}

            {secret && (
              <div className="store-setup-card">
                <p>{t("totpSetupInstructions")}</p>
                <label className="store-field" htmlFor="totp-setup-secret">
                  {t("totpSetupKeyLabel")}
                  <input
                    id="totp-setup-secret"
                    readOnly
                    value={secret}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
              </div>
            )}

            {(canVerifyEnrollment || needsVerification) && (
              <form className="auth-form" onSubmit={verifyCode}>
                <div className="store-field">
                  <label htmlFor="totp-code">{t("totpVerifyCodeLabel")}</label>
                  <input
                    autoComplete="one-time-code"
                    autoFocus
                    id="totp-code"
                    maxLength={32}
                    onChange={(event) => setCode(event.target.value)}
                    required
                    value={code}
                  />
                </div>
                <button className="primary-button" disabled={saving} type="submit">
                  {saving ? t("totpVerifying") : t("totpVerifyButton")}
                </button>
              </form>
            )}

            {status?.enabled && !needsVerification && (
              <div>
                <p>{t("totpEnabled")}</p>
                <p>
                  {t("totpRecoveryRemaining")}: {status.recoveryCodesRemaining}
                </p>
                <Link
                  className="primary-link"
                  href={status.hasStores ? "/products" : "/onboarding"}
                >
                  {status.hasStores
                    ? t("totpContinueWorkspace")
                    : t("totpContinueOnboarding")}
                </Link>
              </div>
            )}

            {recoveryCodes.length > 0 && (
              <section aria-labelledby="totp-recovery-title">
                <h2 id="totp-recovery-title">{t("totpRecoveryTitle")}</h2>
                <p>{t("totpRecoveryWarning")}</p>
                <ul className="totp-recovery-codes">
                  {recoveryCodes.map((recoveryCode) => (
                    <li key={recoveryCode}>
                      <code>{recoveryCode}</code>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </section>
      {canChangePassword && (
        <PasswordChangeForm
          onPasswordChanged={() =>
            setStatus((current) =>
              current ? { ...current, mfaVerifiedAt: null } : current,
            )
          }
        />
      )}
    </main>
  );
}
