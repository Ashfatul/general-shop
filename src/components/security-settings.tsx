"use client";

import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import { PasswordChangeForm } from "@/components/password-change-form";
import {
  Badge,
  Button,
  InlineNotice,
  OtpInput,
  Skeleton,
} from "@/components/ui";

type SecurityStatus = {
  enabled: boolean;
  enrollmentPending: boolean;
  recoveryCodesRemaining: number;
  mfaVerifiedAt: string | null;
  hasStores: boolean;
};

type ApiResponse = {
  secret?: string;
  provisioningUri?: string;
  recoveryCodes?: string[];
  recoveryCodesRemaining?: number;
  mfaVerifiedAt?: string;
  error?: { code?: string };
};

export function SecuritySettings({
  canChangePassword = true,
}: {
  canChangePassword?: boolean;
}) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [secret, setSecret] = useState("");
  const [provisioningUri, setProvisioningUri] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadStatus() {
      try {
        const response = await fetch("/api/v1/auth/totp", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result = (await response.json()) as SecurityStatus & {
          error?: { code?: string };
        };
        if (!response.ok) {
          setError(
            isBn ? "সিকিউরিটি অবস্থা লোড করা যায়নি।" : "Could not load security status.",
          );
          return;
        }
        setStatus(result);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            isBn ? "সিকিউরিটি অবস্থা লোড করা যায়নি।" : "Could not load security status.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadStatus();
    return () => controller.abort();
  }, [isBn]);

  useEffect(() => {
    if (!provisioningUri) {
      setQrDataUrl("");
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(provisioningUri, {
      margin: 1,
      width: 220,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            isBn
              ? "QR কোড তৈরি করা যায়নি। ম্যানুয়াল কী ব্যবহার করুন।"
              : "Could not render the QR code. Use the manual key instead.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [provisioningUri, isBn]);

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
        setError(
          result.error?.code === "TOTP_ALREADY_ENABLED"
            ? isBn
              ? "টু-ফ্যাক্টর ইতিমধ্যে চালু আছে।"
              : "Two-factor authentication is already enabled."
            : result.error?.code === "INTEGRATION_UNAVAILABLE"
              ? isBn
                ? "অথেনটিকেটর সেটআপ এই মুহূর্তে উপলব্ধ নয়।"
                : "Authenticator setup is unavailable right now."
              : isBn
                ? "সেটআপ শুরু করা যায়নি।"
                : "Could not start enrollment.",
        );
        return;
      }
      setSecret(result.secret);
      setProvisioningUri(result.provisioningUri ?? "");
      setStatus((current) =>
        current ? { ...current, enrollmentPending: true } : current,
      );
    } catch {
      setError(isBn ? "সেটআপ শুরু করা যায়নি।" : "Could not start enrollment.");
    } finally {
      setSaving(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setError(
        isBn
          ? "অথেনটিকেটর অ্যাপ থেকে ৬ সংখ্যার কোড লিখুন।"
          : "Enter the 6-digit code from your authenticator app.",
      );
      return;
    }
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
        setError(
          result.error?.code === "INVALID_CODE"
            ? isBn
              ? "কোডটি সঠিক নয় বা আগেই ব্যবহৃত হয়েছে।"
              : "The code is invalid or has already been used."
            : result.error?.code === "RATE_LIMITED"
              ? isBn
                ? "অনেকবার ভুল চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।"
                : "Too many attempts. Try again later."
              : isBn
                ? "কোড যাচাই করা যায়নি।"
                : "Could not verify the code.",
        );
        return;
      }
      setSecret("");
      setProvisioningUri("");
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
      setNotice(isBn ? "টু-ফ্যাক্টর যাচাইকরণ চালু হয়েছে।" : "Two-factor authentication enabled.");
      window.dispatchEvent(new CustomEvent("general-shop:refresh-workspace"));
    } catch {
      setError(isBn ? "কোড যাচাই করা যায়নি।" : "Could not verify the code.");
    } finally {
      setSaving(false);
    }
  }

  async function disableTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disableCode.length !== 6) {
      setError(
        isBn
          ? "নিষ্ক্রিয় করতে ৬ সংখ্যার কোড লিখুন।"
          : "Enter the 6-digit code to disable two-factor authentication.",
      );
      return;
    }
    setDisabling(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/auth/totp", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: disableCode }),
      });
      const result = (await response.json()) as { error?: { code?: string } };
      if (!response.ok) {
        setError(
          result.error?.code === "INVALID_CODE"
            ? isBn
              ? "কোডটি সঠিক নয়।"
              : "The verification code is invalid."
            : result.error?.code === "RATE_LIMITED"
              ? isBn
                ? "অনেকবার ভুল চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।"
                : "Too many attempts. Try again later."
              : isBn
                ? "টু-ফ্যাক্টর নিষ্ক্রিয় করা যায়নি।"
                : "Could not disable two-factor authentication.",
        );
        return;
      }
      setDisableCode("");
      setDisableOpen(false);
      setRecoveryCodes([]);
      setStatus((current) =>
        current
          ? { ...current, enabled: false, recoveryCodesRemaining: 0, mfaVerifiedAt: null }
          : current,
      );
      setNotice(isBn ? "টু-ফ্যাক্টর নিষ্ক্রিয় হয়েছে।" : "Two-factor authentication disabled.");
      window.dispatchEvent(new CustomEvent("general-shop:refresh-workspace"));
    } catch {
      setError(isBn ? "নিষ্ক্রিয় করা যায়নি।" : "Could not disable two-factor authentication.");
    } finally {
      setDisabling(false);
    }
  }

  async function copyRecoveryCodes() {
    if (recoveryCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="settings-section-stack">
      <div className="panel settings-panel">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "টু-ফ্যাক্টর যাচাইকরণ (2FA)" : "Two-factor authentication (2FA)"}</h3>
            <p>
              {isBn
                ? "অথেনটিকেটর অ্যাপ দিয়ে অ্যাকাউন্টের নিরাপত্তা বাড়ান। চালু থাকলে সেটিংস পরিবর্তন ও পাসওয়ার্ড পরিবর্তনে কোড প্রয়োজন হবে।"
                : "Protect your account with an authenticator app. When enabled, codes are required for settings changes and password updates."}
            </p>
          </div>
          {loading ? null : (
            <button
              aria-label={isBn ? "টু-ফ্যাক্টর টগল" : "Toggle two-factor authentication"}
              aria-pressed={Boolean(status?.enabled)}
              className="toggle-switch"
              disabled={saving || disabling}
              onClick={() => {
                setError("");
                setNotice("");
                if (status?.enabled) {
                  setDisableOpen((current) => !current);
                  setDisableCode("");
                } else if (!secret) {
                  void startEnrollment();
                } else {
                  setSecret("");
                  setProvisioningUri("");
                }
              }}
              type="button"
            />
          )}
        </div>

        {loading ? (
          <div className="settings-skeleton">
            <Skeleton height={18} width="42%" />
            <Skeleton height={14} width="70%" />
            <Skeleton height={48} width="100%" />
          </div>
        ) : (
          <>
            <div className="security-status-row">
              <Badge tone={status?.enabled ? "success" : "neutral"}>
                {status?.enabled
                  ? isBn
                    ? "সক্রিয়"
                    : "Enabled"
                  : isBn
                    ? "নিষ্ক্রিয়"
                    : "Disabled"}
              </Badge>
              {status?.enabled ? (
                <span>
                  {isBn ? "রিকভারি কোড বাকি" : "Recovery codes remaining"}:{" "}
                  <strong>{status.recoveryCodesRemaining}</strong>
                </span>
              ) : (
                <span>
                  {isBn
                    ? "ঐচ্ছিক — তবে অত্যন্ত সুপারিশকৃত।"
                    : "Optional, but strongly recommended."}
                </span>
              )}
            </div>

            {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
            {notice ? <InlineNotice>{notice}</InlineNotice> : null}

            {secret ? (
              <div className="totp-enroll">
                <div className="qr-panel">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img alt={isBn ? "2FA QR কোড" : "2FA QR code"} src={qrDataUrl} />
                  ) : (
                    <Skeleton height={220} width={220} radius={12} />
                  )}
                  <div>
                    <h4>{isBn ? "QR কোড স্ক্যান করুন" : "Scan the QR code"}</h4>
                    <p>
                      {isBn
                        ? "Google Authenticator, Authy বা যেকোনো TOTP অ্যাপ দিয়ে QR কোড স্ক্যান করুন।"
                        : "Scan this QR code with Google Authenticator, Authy, or any TOTP app."}
                    </p>
                    <div className="totp-secret-box">
                      <span>{isBn ? "ম্যানুয়াল সেটআপ কী" : "Manual setup key"}</span>
                      <code>{secret}</code>
                    </div>
                  </div>
                </div>
                <form className="auth-form" onSubmit={verifyCode}>
                  <div className="field">
                    <label htmlFor="totp-enroll-code">
                      {isBn ? "অ্যাপ থেকে ৬ সংখ্যার কোড" : "6-digit code from the app"}
                    </label>
                    <OtpInput
                      autoFocus
                      disabled={saving}
                      id="totp-enroll-code"
                      label={isBn ? "যাচাইকরণ কোড" : "Verification code"}
                      onChange={setCode}
                      value={code}
                    />
                  </div>
                  <div className="form-actions">
                    <Button busy={saving} icon="shield" type="submit">
                      {isBn ? "যাচাই করে চালু করুন" : "Verify & enable"}
                    </Button>
                    <Button
                      disabled={saving}
                      onClick={() => {
                        setSecret("");
                        setProvisioningUri("");
                        setCode("");
                        setStatus((current) =>
                          current ? { ...current, enrollmentPending: true } : current,
                        );
                      }}
                      type="button"
                      variant="secondary"
                    >
                      {isBn ? "বাতিল" : "Cancel"}
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}

            {status?.enabled && disableOpen ? (
              <form className="auth-form totp-disable-form" onSubmit={disableTotp}>
                <h4>{isBn ? "টু-ফ্যাক্টর নিষ্ক্রিয় করুন" : "Disable two-factor authentication"}</h4>
                <p className="field-help">
                  {isBn
                    ? "নিষ্ক্রিয় করতে বর্তমান অথেনটিকেটর কোড দিন।"
                    : "Enter a current authenticator code to turn off 2FA."}
                </p>
                <OtpInput
                  disabled={disabling}
                  label={isBn ? "যাচাইকরণ কোড" : "Verification code"}
                  onChange={setDisableCode}
                  value={disableCode}
                />
                <div className="form-actions">
                  <Button busy={disabling} icon="x" type="submit" variant="danger">
                    {isBn ? "নিষ্ক্রিয় করুন" : "Disable 2FA"}
                  </Button>
                  <Button
                    disabled={disabling}
                    onClick={() => {
                      setDisableOpen(false);
                      setDisableCode("");
                    }}
                    type="button"
                    variant="secondary"
                  >
                    {isBn ? "বাতিল" : "Cancel"}
                  </Button>
                </div>
              </form>
            ) : null}

            {recoveryCodes.length > 0 ? (
              <div className="recovery-panel">
                <div className="settings-panel-head">
                  <div>
                    <h4>{isBn ? "রিকভারি কোডসমূহ" : "Recovery codes"}</h4>
                    <p>
                      {isBn
                        ? "এই কোডগুলো নিরাপদ স্থানে সংরক্ষণ করুন। প্রতিটি কোড একবার ব্যবহার করা যায়।"
                        : "Store these codes somewhere safe. Each code can be used once."}
                    </p>
                  </div>
                  <Button icon="file" onClick={() => void copyRecoveryCodes()} variant="secondary">
                    {copied
                      ? isBn
                        ? "কপি হয়েছে"
                        : "Copied"
                      : isBn
                        ? "সব কপি করুন"
                        : "Copy all"}
                  </Button>
                </div>
                <ul className="totp-recovery-codes">
                  {recoveryCodes.map((recoveryCode) => (
                    <li key={recoveryCode}>
                      <code>{recoveryCode}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>

      {canChangePassword ? (
        <div className="panel settings-panel">
          <PasswordChangeForm
            onPasswordChanged={() =>
              setStatus((current) =>
                current ? { ...current, mfaVerifiedAt: null } : current,
              )
            }
          />
        </div>
      ) : (
        <div className="panel settings-panel">
          <InlineNotice kind="info">
            <span className="inline-icon-text">
              <Icon name="lock" />
              {isBn
                ? "এই অ্যাকাউন্টে পাসওয়ার্ড পরিবর্তন উপলব্ধ নয়।"
                : "Password changes are not available for this account."}
            </span>
          </InlineNotice>
        </div>
      )}
    </div>
  );
}
