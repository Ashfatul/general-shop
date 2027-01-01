"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import type { MessageKey } from "@/i18n/messages";

type ShopOption = { id: string; name: string };
type Role = {
  id: string;
  name: string;
  isSystem: boolean;
  permissionKeys: string[];
};
type Permission = { key: string; description: string };
type ShopMember = {
  id: string;
  email: string | null;
  roleId: string;
  roleName: string;
};
type RoleResponse = {
  roles?: Role[];
  permissions?: Permission[];
  members?: ShopMember[];
  role?: Role;
  member?: { id: string; roleId: string; roleName: string };
  error?: { code?: string };
};

function messageForCode(code: string | undefined, t: (key: MessageKey) => string) {
  switch (code) {
    case "MFA_REQUIRED":
      return t("roleMfaRequired");
    case "FORBIDDEN":
      return t("roleAccessDenied");
    case "CONFLICT":
      return t("roleNameConflict");
    case "VALIDATION_ERROR":
      return t("roleValidationFailed");
    default:
      return t("roleRequestFailed");
  }
}

export function ShopRoleEditor({ shops }: { shops: ShopOption[] }) {
  const { t } = useLocale();
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [members, setMembers] = useState<ShopMember[]>([]);
  const [memberRoleIds, setMemberRoleIds] = useState<Record<string, string>>({});
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [selectedPermissionKeys, setSelectedPermissionKeys] = useState<string[]>([]);
  const [newRoleName, setNewRoleName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedRole = useMemo(
    () => roles.find(({ id }) => id === selectedRoleId),
    [roles, selectedRoleId],
  );
  const isDirty = useMemo(() => {
    if (!selectedRole) {
      return false;
    }
    const current = [...selectedRole.permissionKeys].sort();
    const selected = [...selectedPermissionKeys].sort();
    return (
      current.length !== selected.length ||
      current.some((key, index) => key !== selected[index])
    );
  }, [selectedPermissionKeys, selectedRole]);

  useEffect(() => {
    if (!shopId) {
      return;
    }

    const controller = new AbortController();
    async function loadRoles() {
      try {
        const response = await fetch(`/api/v1/shops/${shopId}/roles`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as RoleResponse;
        if (!response.ok) {
          setError(messageForCode(result.error?.code, t));
          return;
        }

        const nextRoles = result.roles ?? [];
        setRoles(nextRoles);
        setPermissions(result.permissions ?? []);
        const nextMembers = result.members ?? [];
        setMembers(nextMembers);
        setMemberRoleIds(
          Object.fromEntries(nextMembers.map(({ id, roleId }) => [id, roleId])),
        );
        setSelectedRoleId(nextRoles[0]?.id ?? "");
        setSelectedPermissionKeys(nextRoles[0]?.permissionKeys ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setError(t("roleRequestFailed"));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadRoles();
    return () => controller.abort();
  }, [shopId, t]);

  async function savePermissions() {
    if (!selectedRole || !isDirty) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/roles/${selectedRole.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permissionKeys: selectedPermissionKeys }),
        },
      );
      const result = (await response.json()) as RoleResponse;
      if (!response.ok || !result.role) {
        setError(messageForCode(result.error?.code, t));
        return;
      }

      setRoles((current) =>
        current.map((role) => (role.id === result.role?.id ? result.role : role)),
      );
      setSelectedPermissionKeys(result.role.permissionKeys);
      setNotice(t("roleSaved"));
    } catch {
      setError(t("roleRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function createRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newRoleName.trim();
    if (!name) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/roles`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, permissionKeys: [] }),
      });
      const result = (await response.json()) as RoleResponse;
      if (!response.ok || !result.role) {
        setError(messageForCode(result.error?.code, t));
        return;
      }

      const createdRole = result.role;
      setRoles((current) =>
        [...current, createdRole].sort((left, right) =>
          left.name.localeCompare(right.name),
        ),
      );
      setSelectedRoleId(createdRole.id);
      setSelectedPermissionKeys([]);
      setNewRoleName("");
      setNotice(t("roleCreated"));
    } catch {
      setError(t("roleRequestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function saveMemberRole(member: ShopMember) {
    const roleId = memberRoleIds[member.id] ?? member.roleId;
    if (roleId === member.roleId) {
      return;
    }

    setSavingMemberId(member.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/v1/shops/${shopId}/members/${member.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roleId }),
        },
      );
      const result = (await response.json()) as RoleResponse;
      if (!response.ok || !result.member) {
        setError(messageForCode(result.error?.code, t));
        return;
      }

      const updatedMember = result.member;
      setMembers((current) =>
        current.map((entry) =>
          entry.id === updatedMember.id
            ? {
                ...entry,
                roleId: updatedMember.roleId,
                roleName: updatedMember.roleName,
              }
            : entry,
        ),
      );
      setMemberRoleIds((current) => ({
        ...current,
        [member.id]: updatedMember.roleId,
      }));
      setNotice(t("roleMemberSaved"));
    } catch {
      setError(t("roleRequestFailed"));
    } finally {
      setSavingMemberId("");
    }
  }

  function togglePermission(permissionKey: string) {
    setSelectedPermissionKeys((current) =>
      current.includes(permissionKey)
        ? current.filter((key) => key !== permissionKey)
        : [...current, permissionKey],
    );
    setNotice("");
  }

  function setGroupPermissions(keys: string[], checked: boolean) {
    setSelectedPermissionKeys((current) => {
      if (checked) {
        return Array.from(new Set([...current, ...keys]));
      }
      return current.filter((key) => !keys.includes(key));
    });
    setNotice("");
  }

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const permission of permissions) {
      const prefix = permission.key.split(".")[0] || "other";
      const list = groups.get(prefix) ?? [];
      list.push(permission);
      groups.set(prefix, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const readCount = useMemo(
    () =>
      selectedPermissionKeys.filter((key) => key.endsWith(".read")).length,
    [selectedPermissionKeys],
  );
  const actionCount = selectedPermissionKeys.length - readCount;

  if (shops.length === 0) {
    return (
      <main className="module-page role-admin-page">
        <p className="eyebrow">{t("settings")}</p>
        <h1>{t("roleAdminTitle")}</h1>
        <section className="module-empty-state">
          <h2>{t("roleNoOwnerShops")}</h2>
          <p>{t("roleNoOwnerShopsHelp")}</p>
          <Link className="primary-link" href="/onboarding">
            {t("createStoreButton")}
          </Link>
        </section>
        <section className="store-setup-card">
        <div className="role-section-heading">
          <div>
            <h2>Account &amp; Access Control</h2>
            <p>How accounts, stores, and permissions are managed across this platform.</p>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: "20px", lineHeight: 1.7 }}>
          <li>
            <strong>Who can create an account:</strong> Anyone can register at{" "}
            <code>/register</code> with email verification (and optional Bangladesh mobile number).
          </li>
          <li>
            <strong>Who can create a store:</strong> Verified accounts with TOTP/MFA enabled can create draft stores at{" "}
            <code>/onboarding</code>.
          </li>
          <li>
            <strong>Who approves / suspends stores:</strong> Platform <code>SUPER_ADMIN</code> accounts with MFA at{" "}
            <code>/platform/stores</code>.
          </li>
          <li>
            <strong>Who manages shop roles &amp; members:</strong> The shop <code>Owner</code> (with <code>staff.manage</code> and MFA) here at{" "}
            <code>/settings/roles</code>.
          </li>
          <li>
            <strong>Who manages global permissions:</strong> Platform <code>SUPER_ADMIN</code> accounts with MFA at{" "}
            <code>/platform/permissions</code>.
          </li>
        </ul>
      </section>
    </main>
    );
  }

  return (
    <main className="module-page role-admin-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("settings")}</p>
          <h1>{t("roleAdminTitle")}</h1>
          <p className="page-intro">{t("roleAdminIntro")}</p>
        </div>
        <Link className="secondary-button" href="/platform/permissions">
          {t("globalPermissionCatalogLink")}
        </Link>
      </div>

      {shops.length > 1 ? (
        <div className="store-field role-shop-select">
          <label htmlFor="role-shop-select">{t("roleShopLabel")}</label>
          <select
            id="role-shop-select"
            onChange={(event) => {
              setLoading(true);
              setRoles([]);
              setPermissions([]);
              setMembers([]);
              setMemberRoleIds({});
              setSelectedRoleId("");
              setSelectedPermissionKeys([]);
              setError("");
              setNotice("");
              setShopId(event.target.value);
            }}
            value={shopId}
          >
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="role-current-shop">{shops[0].name}</p>
      )}

      <section className="store-setup-card role-admin-card">
        <div className="role-section-heading">
          <div>
            <h2>{t("roleSelectTitle")}</h2>
            <p>{t("roleSelectHelp")}</p>
          </div>
        </div>

        {loading ? (
          <p role="status">{t("checkingAccount")}</p>
        ) : error && roles.length === 0 ? (
          <p aria-live="polite" className="form-error" role="alert">
            {error}
          </p>
        ) : (
          <>
            {roles.length === 0 ? (
              <p>{t("roleNoEditableRoles")}</p>
            ) : (
              <>
                <div aria-label={t("roleSelectTitle")} className="role-selector-grid">
                  {roles.map((role) => (
                    <button
                      aria-pressed={role.id === selectedRoleId}
                      className={`secondary-button role-selector${role.id === selectedRoleId ? " is-selected" : ""}`}
                      key={role.id}
                      onClick={() => {
                        setSelectedRoleId(role.id);
                        setSelectedPermissionKeys(role.permissionKeys);
                        setError("");
                        setNotice("");
                      }}
                      type="button"
                    >
                      {role.name}
                    </button>
                  ))}
                </div>

                {selectedRole && (
                  <section aria-labelledby="role-permissions-heading">
                    <div className="role-section-heading">
                      <div>
                        <h2 id="role-permissions-heading">
                          {t("rolePermissionsTitle")}: {selectedRole.name}
                        </h2>
                        <p>{t("rolePermissionsHelp")}</p>
                      </div>
                    </div>
                    <div
                      className="role-summary-strip"
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "12px",
                        marginBottom: "16px",
                        fontSize: "13px",
                        color: "var(--ink-soft)",
                      }}
                    >
                      <span>
                        <strong>{selectedPermissionKeys.length}</strong> /{" "}
                        {permissions.length} enabled
                      </span>
                      <span>
                        View (<code>.read</code>): <strong>{readCount}</strong>
                      </span>
                      <span>
                        Change / Do: <strong>{actionCount}</strong>
                      </span>
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gap: "16px",
                      }}
                    >
                      {groupedPermissions.map(([group, groupPermissions]) => {
                        const groupKeys = groupPermissions.map((p) => p.key);
                        const selectedInGroup = groupKeys.filter((key) =>
                          selectedPermissionKeys.includes(key),
                        ).length;
                        const allSelected =
                          groupKeys.length > 0 &&
                          selectedInGroup === groupKeys.length;

                        return (
                          <fieldset
                            key={group}
                            style={{
                              border: "1px solid var(--line)",
                              borderRadius: "12px",
                              padding: "12px 14px",
                              margin: 0,
                            }}
                          >
                            <legend
                              style={{
                                padding: "0 6px",
                                fontWeight: 600,
                                textTransform: "capitalize",
                                fontSize: "14px",
                              }}
                            >
                              {group} ({selectedInGroup}/{groupKeys.length})
                            </legend>
                            <div
                              style={{
                                display: "flex",
                                gap: "8px",
                                marginBottom: "10px",
                              }}
                            >
                              <button
                                className="secondary-button"
                                disabled={allSelected || saving}
                                onClick={() =>
                                  setGroupPermissions(groupKeys, true)
                                }
                                style={{
                                  minHeight: "30px",
                                  padding: "0 10px",
                                  fontSize: "12px",
                                }}
                                type="button"
                              >
                                Select all
                              </button>
                              <button
                                className="secondary-button"
                                disabled={selectedInGroup === 0 || saving}
                                onClick={() =>
                                  setGroupPermissions(groupKeys, false)
                                }
                                style={{
                                  minHeight: "30px",
                                  padding: "0 10px",
                                  fontSize: "12px",
                                }}
                                type="button"
                              >
                                Clear
                              </button>
                            </div>
                            <div className="role-permission-grid">
                              {groupPermissions.map((permission) => (
                                <label
                                  className="role-permission-option"
                                  key={permission.key}
                                >
                                  <input
                                    checked={selectedPermissionKeys.includes(
                                      permission.key,
                                    )}
                                    disabled={saving}
                                    onChange={() =>
                                      togglePermission(permission.key)
                                    }
                                    type="checkbox"
                                  />
                                  <span>
                                    <strong>{permission.key}</strong>
                                    <span>{permission.description}</span>
                                  </span>
                                </label>
                              ))}
                            </div>
                          </fieldset>
                        );
                      })}
                    </div>
                    <div className="role-form-footer">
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
                      <button
                        className="primary-button"
                        disabled={!isDirty || saving}
                        onClick={() => void savePermissions()}
                        type="button"
                      >
                        {saving ? t("roleSaving") : t("roleSaveButton")}
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </section>

      <section className="store-setup-card role-create-card">
        <div className="role-section-heading">
          <div>
            <h2>{t("roleCreateTitle")}</h2>
            <p>{t("roleCreateHelp")}</p>
          </div>
        </div>
        <form className="role-create-form" onSubmit={createRole}>
          <div className="store-field">
            <label htmlFor="new-role-name">{t("roleNameLabel")}</label>
            <input
              id="new-role-name"
              maxLength={40}
              minLength={2}
              onChange={(event) => setNewRoleName(event.target.value)}
              required
              value={newRoleName}
            />
          </div>
          <button
            className="secondary-button"
            disabled={saving || loading}
            type="submit"
          >
            {t("roleCreateButton")}
          </button>
        </form>
        {error && roles.length > 0 && (
          <p aria-live="polite" className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="store-setup-card">
        <div className="role-section-heading">
          <div>
            <h2>{t("roleMembersTitle")}</h2>
            <p>{t("roleMembersHelp")}</p>
          </div>
        </div>
        {members.length === 0 ? (
          <p>{t("roleNoMembers")}</p>
        ) : (
          <div className="role-member-list">
            {members.map((member) => {
              const roleId = memberRoleIds[member.id] ?? member.roleId;
              return (
                <div className="role-member-row" key={member.id}>
                  <span className="role-member-email">
                    {member.email ?? t("roleMemberFallback")}
                  </span>
                  <select
                    aria-label={`${t("roleAssignLabel")}: ${member.email ?? member.id}`}
                    disabled={roles.length === 0 || savingMemberId === member.id}
                    onChange={(event) =>
                      setMemberRoleIds((current) => ({
                        ...current,
                        [member.id]: event.target.value,
                      }))
                    }
                    value={roleId}
                  >
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="secondary-button"
                    disabled={roleId === member.roleId || savingMemberId === member.id}
                    onClick={() => void saveMemberRole(member)}
                    type="button"
                  >
                    {savingMemberId === member.id
                      ? t("roleSaving")
                      : t("roleAssignButton")}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <section className="store-setup-card">
        <div className="role-section-heading">
          <div>
            <h2>Account &amp; Access Control</h2>
            <p>How accounts, stores, and permissions are managed across this platform.</p>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: "20px", lineHeight: 1.7 }}>
          <li>
            <strong>Who can create an account:</strong> Anyone can register at{" "}
            <code>/register</code> with email verification (and optional Bangladesh mobile number).
          </li>
          <li>
            <strong>Who can create a store:</strong> Verified accounts with TOTP/MFA enabled can create draft stores at{" "}
            <code>/onboarding</code>.
          </li>
          <li>
            <strong>Who approves / suspends stores:</strong> Platform <code>SUPER_ADMIN</code> accounts with MFA at{" "}
            <code>/platform/stores</code>.
          </li>
          <li>
            <strong>Who manages shop roles &amp; members:</strong> The shop <code>Owner</code> (with <code>staff.manage</code> and MFA) here at{" "}
            <code>/settings/roles</code>.
          </li>
          <li>
            <strong>Who manages global permissions:</strong> Platform <code>SUPER_ADMIN</code> accounts with MFA at{" "}
            <code>/platform/permissions</code>.
          </li>
        </ul>
      </section>
    </main>
  );
}
