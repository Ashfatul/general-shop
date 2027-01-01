"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";

function messageForCode(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "INTEGRATION_UNAVAILABLE":
      return t("passwordChangeUnavailable");
    case "INVALID_CREDENTIALS":
      return t("passwordChangeInvalid");
    case "CONFLICT":
      return t("passwordChangeConflict");
    default:
      return t("passwordChangeRequestFailed");
  }
}

export function PasswordChangeForm({
  onPasswordChanged,
}: {
  onPasswordChanged: () => void;
}) {
  const { t } = useLocale();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== passwordConfirmation) {
      setError(t("passwordsDoNotMatch"));
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/v1/auth/password/change", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = (await response.json()) as { error?: { code?: string } };
      if (!response.ok) {
        setError(messageForCode(result.error?.code, t));
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setPasswordConfirmation("");
      onPasswordChanged();
      setNotice(t("passwordChangeComplete"));
    } catch {
      setError(t("passwordChangeRequestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="store-setup-card">
      <h2>{t("passwordChangeTitle")}</h2>
      <p>{t("passwordChangeIntro")}</p>
      <form className="auth-form" onSubmit={changePassword}>
        <div className="store-field">
          <label htmlFor="current-password">{t("passwordChangeCurrentLabel")}</label>
          <input
            autoComplete="current-password"
            id="current-password"
            maxLength={128}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
            type="password"
            value={currentPassword}
          />
        </div>
        <div className="store-field">
          <label htmlFor="new-password">{t("passwordChangeNewLabel")}</label>
          <input
            autoComplete="new-password"
            id="new-password"
            maxLength={128}
            minLength={12}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            type="password"
            value={newPassword}
          />
        </div>
        <div className="store-field">
          <label htmlFor="confirm-new-password">{t("confirmPasswordLabel")}</label>
          <input
            autoComplete="new-password"
            id="confirm-new-password"
            maxLength={128}
            minLength={12}
            onChange={(event) => setPasswordConfirmation(event.target.value)}
            required
            type="password"
            value={passwordConfirmation}
          />
        </div>
        {error && <p aria-live="polite" className="form-error" role="alert">{error}</p>}
        {notice && <p aria-live="polite" className="auth-notice" role="status">{notice}</p>}
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? t("totpVerifying") : t("passwordChangeButton")}
        </button>
      </form>
    </section>
  );
}
