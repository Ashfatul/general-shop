"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button, InlineNotice, OtpInput, PasswordInput } from "@/components/ui";

export function PasswordChangeForm({
  onPasswordChanged,
}: {
  onPasswordChanged: () => void;
}) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/auth/totp", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const result = (await response.json()) as { enabled?: boolean };
        if (!controller.signal.aborted) setTotpEnabled(Boolean(result.enabled));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== passwordConfirmation) {
      setError(isBn ? "নতুন পাসওয়ার্ড দুটি মিলছে না।" : "The new passwords do not match.");
      return;
    }
    if (totpEnabled && code.length !== 6) {
      setError(
        isBn
          ? "অথেনটিকেটর অ্যাপ থেকে ৬ সংখ্যার কোড লিখুন।"
          : "Enter the 6-digit code from your authenticator app.",
      );
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/password/change", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          ...(totpEnabled ? { code } : {}),
        }),
      });
      const result = (await response.json()) as { error?: { code?: string } };
      if (!response.ok) {
        switch (result.error?.code) {
          case "INTEGRATION_UNAVAILABLE":
            setError(
              isBn
                ? "পাসওয়ার্ড পরিবর্তন এই পরিবেশে নিষ্ক্রিয়।"
                : "Password changes are unavailable in this environment.",
            );
            break;
          case "INVALID_CREDENTIALS":
            setError(
              isBn ? "বর্তমান পাসওয়ার্ড সঠিক নয়।" : "The current password is incorrect.",
            );
            break;
          case "INVALID_CODE":
            setError(
              isBn ? "যাচাইকরণ কোড সঠিক নয়।" : "The verification code is invalid.",
            );
            break;
          case "TOTP_REQUIRED":
            setError(
              isBn
                ? "পাসওয়ার্ড পরিবর্তনের জন্য ২FA কোড প্রয়োজন।"
                : "A two-factor code is required to change your password.",
            );
            break;
          case "RATE_LIMITED":
            setError(
              isBn
                ? "অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।"
                : "Too many invalid attempts. Try again later.",
            );
            break;
          case "CONFLICT":
            setError(
              isBn
                ? "পাসওয়ার্ড অন্য কোথাও পরিবর্তিত হয়েছে। আবার সাইন ইন করুন।"
                : "The password changed elsewhere. Sign in again.",
            );
            break;
          default:
            setError(
              isBn
                ? "পাসওয়ার্ড পরিবর্তন করা যায়নি।"
                : "Could not change password.",
            );
        }
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setPasswordConfirmation("");
      setCode("");
      onPasswordChanged();
      setNotice(isBn ? "পাসওয়ার্ড পরিবর্তন হয়েছে।" : "Password changed.");
    } catch {
      setError(
        isBn ? "পাসওয়ার্ড পরিবর্তন করা যায়নি।" : "Could not change password.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-section">
      <div className="settings-section-head">
        <div>
          <h3>{isBn ? "পাসওয়ার্ড পরিবর্তন" : "Change password"}</h3>
          <p>
            {isBn
              ? "পাসওয়ার্ড পরিবর্তন করলে অন্য সব সেশন থেকে সাইন আউট হয়ে যাবে।"
              : "Changing your password signs out every other session."}
          </p>
        </div>
      </div>
      <form className="auth-form" onSubmit={changePassword}>
        <PasswordInput
          autoComplete="current-password"
          id="current-password"
          label={isBn ? "বর্তমান পাসওয়ার্ড" : "Current password"}
          maxLength={128}
          onChange={(event) => setCurrentPassword(event.target.value)}
          required
          toggleLabels={{
            show: isBn ? "দেখান" : "Show password",
            hide: isBn ? "লুকান" : "Hide password",
          }}
          value={currentPassword}
        />
        <div className="field-grid">
          <PasswordInput
            autoComplete="new-password"
            id="new-password"
            label={isBn ? "নতুন পাসওয়ার্ড" : "New password"}
            maxLength={128}
            minLength={12}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            toggleLabels={{
              show: isBn ? "দেখান" : "Show password",
              hide: isBn ? "লুকান" : "Hide password",
            }}
            value={newPassword}
          />
          <PasswordInput
            autoComplete="new-password"
            id="confirm-new-password"
            label={isBn ? "নতুন পাসওয়ার্ড নিশ্চিত করুন" : "Confirm new password"}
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
        </div>
        <span className="field-help">
          {isBn
            ? "কমপক্ষে ১২ অক্ষর, বড়-ছোট হাতের অক্ষর, সংখ্যা ও চিহ্ন ব্যবহার করুন।"
            : "Use at least 12 characters with mixed case, numbers, and symbols."}
        </span>
        {totpEnabled ? (
          <div className="field">
            <label>{isBn ? "অথেনটিকেটর কোড" : "Authenticator code"}</label>
            <OtpInput
              disabled={busy}
              label={isBn ? "অথেনটিকেটর কোড" : "Authenticator code"}
              onChange={setCode}
              value={code}
            />
            <span className="field-help">
              {isBn
                ? "টু-ফ্যাক্টর চালু থাকায় পাসওয়ার্ড পরিবর্তনের জন্য কোড দিন।"
                : "Two-factor authentication is enabled, so a code is required."}
            </span>
          </div>
        ) : null}
        {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
        {notice ? <InlineNotice>{notice}</InlineNotice> : null}
        <div className="form-actions">
          <Button busy={busy} icon="lock" type="submit">
            {busy
              ? isBn
                ? "সংরক্ষণ হচ্ছে..."
                : "Saving..."
              : isBn
                ? "পাসওয়ার্ড পরিবর্তন করুন"
                : "Change password"}
          </Button>
        </div>
      </form>
    </div>
  );
}
