"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SkeletonTable,
} from "@/components/ui";

type Permission = { key: string; description: string };
type ApiResponse = {
  permissions?: Permission[];
  permission?: Permission;
  error?: { code?: string; message?: string };
};

export function PlatformPermissionManager() {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const errorMessage = useCallback(
    (code: string | undefined) => {
      switch (code) {
        case "MFA_REQUIRED":
          return isBn
            ? "পারমিশন পরিবর্তনের আগে ২FA যাচাই করুন।"
            : "Verify two-factor authentication before changing permissions.";
        case "FORBIDDEN":
          return isBn
            ? "শুধুমাত্র সুপার অ্যাডমিন গ্লোবাল পারমিশন পরিচালনা করতে পারেন।"
            : "Only a platform super admin can manage global permissions.";
        case "CONFLICT":
          return isBn
            ? "এই কী দিয়ে একটি পারমিশন ইতিমধ্যে আছে।"
            : "A permission with this key already exists.";
        default:
          return isBn
            ? "পারমিশন অনুরোধ ব্যর্থ হয়েছে।"
            : "Permission request failed.";
      }
    },
    [isBn],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/v1/platform/permissions", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setError(errorMessage(result.error?.code));
        return;
      }
      setPermissions(result.permissions ?? []);
    } catch {
      setError(
        isBn
          ? "পারমিশন অনুরোধ ব্যর্থ হয়েছে।"
          : "Permission request failed.",
      );
    } finally {
      setLoading(false);
    }
  }, [errorMessage, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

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
        setError(errorMessage(result.error?.code));
        return;
      }
      setPermissions((current) =>
        [...current, result.permission as Permission].sort((left, right) =>
          left.key.localeCompare(right.key),
        ),
      );
      setNewKey("");
      setNewDescription("");
      setNotice(isBn ? "নতুন পারমিশন তৈরি হয়েছে।" : "Permission created.");
    } catch {
      setError(
        isBn ? "পারমিশন অনুরোধ ব্যর্থ হয়েছে।" : "Permission request failed.",
      );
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
        setError(errorMessage(result.error?.code));
        return;
      }
      setPermissions((current) =>
        current.map((entry) =>
          entry.key === result.permission?.key ? (result.permission as Permission) : entry,
        ),
      );
      setNotice(isBn ? "পারমিশন সংরক্ষণ হয়েছে।" : "Permission saved.");
    } catch {
      setError(
        isBn ? "পারমিশন অনুরোধ ব্যর্থ হয়েছে।" : "Permission request failed.",
      );
    } finally {
      setSavingKey("");
    }
  }

  return (
    <section className="page-stack">
      <PageHeader
        eyebrow={isBn ? "প্ল্যাটফর্ম" : "Platform"}
        title={isBn ? "গ্লোবাল পারমিশন" : "Global permissions"}
        subtitle={
          isBn
            ? "প্ল্যাটফর্ম-স্তরের পারমিশন কী ও বিবরণ পরিচালনা করুন।"
            : "Manage platform-level permission keys and descriptions."
        }
        actions={
          <Link className="secondary-button" href="/settings?tab=roles">
            <Icon className="button-icon" name="shield" />
            <span>{isBn ? "স্টোর রোল" : "Store roles"}</span>
          </Link>
        }
      />

      {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
      {notice ? <InlineNotice>{notice}</InlineNotice> : null}

      <div className="panel settings-form">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "নতুন পারমিশন তৈরি করুন" : "Create permission"}</h3>
            <p>
              {isBn
                ? "কী ফরম্যাট: group.action, যেমন catalog.write"
                : "Use the group.action format, e.g. catalog.write"}
            </p>
          </div>
        </div>
        <form className="permission-create-form" onSubmit={createPermission}>
          <div className="field">
            <label htmlFor="global-permission-key">
              {isBn ? "পারমিশন কী" : "Permission key"}
            </label>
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
          <div className="field">
            <label htmlFor="global-permission-description">
              {isBn ? "বিবরণ" : "Description"}
            </label>
            <input
              id="global-permission-description"
              maxLength={200}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder={
                isBn ? "এই পারমিশন কী করতে দেয়" : "What this permission allows"
              }
              required
              value={newDescription}
            />
          </div>
          <Button busy={creating} icon="plus" type="submit">
            {isBn ? "তৈরি করুন" : "Create"}
          </Button>
        </form>
      </div>

      <div className="panel">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "পারমিশন ক্যাটালগ" : "Permission catalog"}</h3>
            <p>
              {isBn
                ? "সব নিবন্ধিত পারমিশন এবং তাদের বর্ণনা সম্পাদনা করুন।"
                : "All registered permissions and their editable descriptions."}
            </p>
          </div>
          <Badge tone="primary">
            {permissions.length} {isBn ? "পারমিশন" : "permissions"}
          </Badge>
        </div>
        {loading ? (
          <SkeletonTable columns={3} rows={6} />
        ) : permissions.length === 0 ? (
          <EmptyState
            icon="shield"
            title={isBn ? "কোনো পারমিশন নেই" : "No permissions yet"}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isBn ? "কী" : "Key"}</th>
                  <th>{isBn ? "বিবরণ" : "Description"}</th>
                  <th className="cell-right">{isBn ? "ক্রিয়া" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {permissions.map((permission) => (
                  <tr key={permission.key}>
                    <td>
                      <code className="permission-key-code">{permission.key}</code>
                    </td>
                    <td>
                      <input
                        aria-label={`${isBn ? "বিবরণ" : "Description"}: ${permission.key}`}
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
                    </td>
                    <td className="cell-right">
                      <Button
                        busy={savingKey === permission.key}
                        icon="save"
                        onClick={() => void saveDescription(permission)}
                        variant="secondary"
                      >
                        {isBn ? "সংরক্ষণ" : "Save"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
