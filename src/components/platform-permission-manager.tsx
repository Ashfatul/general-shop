"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";

type Permission = { key: string; description: string };
type ApiResponse = {
  permissions?: Permission[];
  permission?: Permission;
  error?: { code?: string };
};

function errorMessage(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "MFA_REQUIRED":
      return t("roleMfaRequired");
    case "FORBIDDEN":
      return t("globalPermissionAccessDenied");
    case "CONFLICT":
      return t("globalPermissionConflict");
    default:
      return t("globalPermissionRequestFailed");
  }
}

export function PlatformPermissionManager() {
  const { t } = useLocale();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/platform/permissions", {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as ApiResponse;
        if (!response.ok) {
          setError(errorMessage(result.error?.code, t));
          return;
        }
        setPermissions(result.permissions ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setError(t("globalPermissionRequestFailed"));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [t]);

  async function createPermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/platform/permissions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: newKey.trim(),
          description: newDescription.trim(),
        }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.permission) {
        setError(errorMessage(result.error?.code, t));
        return;
      }

      setPermissions((current) =>
        [...current, result.permission!].sort((left, right) =>
          left.key.localeCompare(right.key),
        ),
      );
      setNewKey("");
      setNewDescription("");
      setNotice(t("globalPermissionCreated"));
    } catch {
      setError(t("globalPermissionRequestFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function saveDescription(permission: Permission) {
    setSavingKey(permission.key);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/platform/permissions", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(permission),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok || !result.permission) {
        setError(errorMessage(result.error?.code, t));
        return;
      }
      setPermissions((current) =>
        current.map((entry) =>
          entry.key === result.permission?.key ? result.permission : entry,
        ),
      );
      setNotice(t("globalPermissionSaved"));
    } catch {
      setError(t("globalPermissionRequestFailed"));
    } finally {
      setSavingKey("");
    }
  }

  return (
    <main className="module-page role-admin-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("settings")}</p>
          <h1>{t("globalPermissionTitle")}</h1>
          <p className="page-intro">{t("globalPermissionIntro")}</p>
        </div>
        <Link className="secondary-button" href="/settings/roles">
          {t("roleAdminTitle")}
        </Link>
      </div>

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

      <section className="store-setup-card">
        <h2>{t("globalPermissionCreateTitle")}</h2>
        <p>{t("globalPermissionCreateHelp")}</p>
        <form className="role-create-form" onSubmit={createPermission}>
          <div className="store-field">
            <label htmlFor="global-permission-key">{t("globalPermissionKeyLabel")}</label>
            <input
              autoComplete="off"
              id="global-permission-key"
              maxLength={100}
              onChange={(event) => setNewKey(event.target.value)}
              pattern="[a-z][a-z0-9]*(\.[a-z][a-z0-9]*){1,5}"
              placeholder="catalog.write"
              required
              value={newKey}
            />
          </div>
          <div className="store-field">
            <label htmlFor="global-permission-description">
              {t("globalPermissionDescriptionLabel")}
            </label>
            <input
              id="global-permission-description"
              maxLength={200}
              onChange={(event) => setNewDescription(event.target.value)}
              required
              value={newDescription}
            />
          </div>
          <button className="primary-button" disabled={creating} type="submit">
            {creating ? t("roleSaving") : t("globalPermissionCreateButton")}
          </button>
        </form>
      </section>

      <section className="store-setup-card">
        <div className="role-section-heading">
          <div>
            <h2>{t("globalPermissionCatalogTitle")}</h2>
            <p>{t("globalPermissionCatalogHelp")}</p>
          </div>
        </div>
        {loading ? (
          <p role="status">{t("checkingAccount")}</p>
        ) : (
          <div className="role-catalog-list">
            {permissions.map((permission) => (
              <div className="role-catalog-row" key={permission.key}>
                <code>{permission.key}</code>
                <input
                  aria-label={`${t("globalPermissionDescriptionLabel")}: ${permission.key}`}
                  maxLength={200}
                  onChange={(event) =>
                    setPermissions((current) =>
                      current.map((entry) =>
                        entry.key === permission.key
                          ? { ...entry, description: event.target.value }
                          : entry,
                      ),
                    )
                  }
                  value={permission.description}
                />
                <button
                  className="secondary-button"
                  disabled={savingKey === permission.key}
                  onClick={() => void saveDescription(permission)}
                  type="button"
                >
                  {savingKey === permission.key
                    ? t("roleSaving")
                    : t("globalPermissionSaveButton")}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
