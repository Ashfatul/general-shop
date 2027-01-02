"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useLocale } from "@/components/locale-provider";
import {
  Badge,
  Button,
  EmptyState,
  InlineNotice,
  Modal,
  SearchableSelect,
  Skeleton,
  SkeletonTable,
} from "@/components/ui";
import { useActiveShopId } from "@/components/workspace-provider";

type ShopOption = { id: string; name: string };
type Role = {
  id: string;
  name: string;
  isSystem: boolean;
  isOwner?: boolean;
  permissionKeys: string[];
  _count?: { memberships: number };
};
type Permission = { key: string; description: string };
type ShopMember = {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId: string;
  roleName: string;
};

type RoleForm = {
  id: string | null;
  name: string;
  permissionKeys: string[];
  isOwner: boolean;
};

export function ShopRoleEditor({ shops }: { shops: ShopOption[] }) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [shopId, selectShop] = useActiveShopId(shops);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [members, setMembers] = useState<ShopMember[]>([]);
  const [loading, setLoading] = useState(Boolean(shopId));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<RoleForm>({
    id: null,
    name: "",
    permissionKeys: [],
    isOwner: false,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const load = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/roles`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        roles?: Role[];
        permissions?: Permission[];
        members?: ShopMember[];
        error?: { code?: string; message?: string };
      };
      if (!response.ok) {
        setError(
          result.error?.code === "MFA_REQUIRED"
            ? isBn
              ? "রোল পরিচালনার আগে ২FA যাচাই করুন।"
              : "Verify two-factor authentication before managing roles."
            : result.error?.code === "FORBIDDEN"
              ? isBn
                ? "শুধুমাত্র স্টোরের মালিক রোল পরিচালনা করতে পারেন।"
                : "Only the store owner can manage roles."
              : result.error?.message ??
                (isBn ? "রোল লোড করা যায়নি।" : "Could not load roles."),
        );
        return;
      }
      setRoles(result.roles ?? []);
      setPermissions(result.permissions ?? []);
      setMembers(result.members ?? []);
    } catch {
      setError(isBn ? "রোল লোড করা যায়নি।" : "Could not load roles.");
    } finally {
      setLoading(false);
    }
  }, [shopId, isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const permission of permissions) {
      const group = permission.key.split(".")[0] ?? "general";
      const list = groups.get(group) ?? [];
      list.push(permission);
      groups.set(group, list);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  function openCreate() {
    setForm({ id: null, name: "", permissionKeys: [], isOwner: false });
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(role: Role) {
    setForm({
      id: role.id,
      name: role.name,
      permissionKeys: role.permissionKeys ?? [],
      isOwner: Boolean(role.isOwner || role.name === "Owner"),
    });
    setFormError("");
    setModalOpen(true);
  }

  function togglePermission(key: string) {
    setForm((current) => ({
      ...current,
      permissionKeys: current.permissionKeys.includes(key)
        ? current.permissionKeys.filter((item) => item !== key)
        : [...current.permissionKeys, key],
    }));
  }

  function toggleGroup(groupPermissions: Permission[]) {
    const keys = groupPermissions.map((permission) => permission.key);
    const allSelected = keys.every((key) => form.permissionKeys.includes(key));
    setForm((current) => ({
      ...current,
      permissionKeys: allSelected
        ? current.permissionKeys.filter((key) => !keys.includes(key))
        : [...new Set([...current.permissionKeys, ...keys])],
    }));
  }

  async function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shopId) return;
    if (form.name.trim().length < 2) {
      setFormError(isBn ? "রোলের নাম কমপক্ষে ২ অক্ষরের হতে হবে।" : "Role name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const response = await fetch(
        form.id
          ? `/api/v1/shops/${shopId}/roles/${form.id}`
          : `/api/v1/shops/${shopId}/roles`,
        {
          method: form.id ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            permissionKeys: form.permissionKeys,
          }),
        },
      );
      const result = (await response.json()) as {
        error?: { code?: string; message?: string; fieldErrors?: { message: string }[] };
      };
      if (!response.ok) {
        setFormError(
          result.error?.code === "CONFLICT"
            ? isBn
              ? "এই নামে একটি রোল ইতিমধ্যে আছে।"
              : "A role with this name already exists."
            : result.error?.fieldErrors?.[0]?.message ??
                result.error?.message ??
                (isBn ? "রোল সংরক্ষণ করা যায়নি।" : "Could not save role."),
        );
        return;
      }
      setModalOpen(false);
      setNotice(
        form.id
          ? isBn
            ? "রোল হালনাগাদ হয়েছে।"
            : "Role updated."
          : isBn
            ? "নতুন রোল তৈরি হয়েছে।"
            : "Role created.",
      );
      await load();
    } catch {
      setFormError(isBn ? "রোল সংরক্ষণ করা যায়নি।" : "Could not save role.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRole(role: Role) {
    if (!shopId || role.isOwner || role.name === "Owner") return;
    if (
      !window.confirm(
        isBn
          ? `"${role.name}" মুছে ফেলবেন? সদস্যদের অন্য রোলে সরিয়ে দেওয়া হবে।`
          : `Delete "${role.name}"? Members will be reassigned to another role.`,
      )
    ) {
      return;
    }
    setDeletingId(role.id);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/roles/${role.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        fallbackRole?: { name: string };
        reassigned?: number;
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "রোল মুছে ফেলা যায়নি।" : "Could not delete role."));
        return;
      }
      setNotice(
        isBn
          ? `রোল মুছে ফেলা হয়েছে${result.reassigned ? ` · ${result.reassigned} জন সদস্য ${result.fallbackRole?.name} রোলে সরানো হয়েছে` : ""}।`
          : `Role deleted${result.reassigned ? ` · ${result.reassigned} member(s) moved to ${result.fallbackRole?.name}` : ""}.`,
      );
      await load();
    } catch {
      setError(isBn ? "রোল মুছে ফেলা যায়নি।" : "Could not delete role.");
    } finally {
      setDeletingId("");
    }
  }

  const assignableRoles = roles.filter((role) => !role.isOwner && role.name !== "Owner");

  if (shops.length === 0) {
    return (
      <div className="panel">
        <EmptyState
          icon="shield"
          title={isBn ? "আপনি কোনো স্টোরের মালিক নন" : "You don't own any store"}
          description={
            isBn
              ? "রোল ও পারমিশন পরিচালনা করতে স্টোরের মালিক হিসেবে সাইন ইন করুন।"
              : "Sign in as a store owner to manage roles and permissions."
          }
        />
      </div>
    );
  }

  return (
    <div className="settings-section-stack">
      {shops.length > 1 ? (
        <div className="panel settings-panel">
          <div className="settings-panel-head">
            <div>
              <h3>{isBn ? "স্টোর নির্বাচন" : "Select store"}</h3>
              <p>
                {isBn
                  ? "রোল ও পারমিশন দেখতে স্টোর বেছে নিন।"
                  : "Choose which store's roles and permissions to manage."}
              </p>
            </div>
            <SearchableSelect
              onChange={selectShop}
              options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
              value={shopId}
            />
          </div>
        </div>
      ) : null}

      {error ? <InlineNotice kind="error">{error}</InlineNotice> : null}
      {notice ? <InlineNotice>{notice}</InlineNotice> : null}

      <div className="panel settings-panel">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "রোল ও পারমিশন" : "Roles & permissions"}</h3>
            <p>
              {isBn
                ? "রোল তৈরি, সম্পাদনা ও মুছে ফেলুন এবং প্রতিটি রোলে পারমিশন নির্ধারণ করুন।"
                : "Create, edit, and delete roles and control exactly what each role can access."}
            </p>
          </div>
          <Button icon="plus" onClick={openCreate}>
            {isBn ? "নতুন রোল" : "New role"}
          </Button>
        </div>

        {loading ? (
          <SkeletonTable columns={4} rows={4} />
        ) : roles.length === 0 ? (
          <EmptyState
            icon="shield"
            title={isBn ? "কোনো রোল নেই" : "No roles yet"}
            action={
              <Button icon="plus" onClick={openCreate}>
                {isBn ? "রোল তৈরি করুন" : "Create role"}
              </Button>
            }
          />
        ) : (
          <div className="role-grid">
            {roles.map((role) => {
              const owner = role.isOwner || role.name === "Owner";
              return (
                <article className="role-card" key={role.id}>
                  <div className="role-card-head">
                    <span className={`role-icon${owner ? " is-owner" : ""}`}>
                      <Icon name={owner ? "shield" : "staff"} />
                    </span>
                    <div>
                      <h4>{role.name}</h4>
                      <span>
                        {(role.permissionKeys ?? []).length} {isBn ? "পারমিশন" : "permissions"}
                        {role._count ? ` · ${role._count.memberships} ${isBn ? "সদস্য" : "members"}` : ""}
                      </span>
                    </div>
                    {owner ? <Badge tone="primary">{isBn ? "মালিক" : "Owner"}</Badge> : null}
                  </div>
                  <div className="role-permission-tags">
                    {owner ? (
                      <span className="role-full-access">
                        {isBn ? "সব পারমিশন স্বয়ংক্রিয়ভাবে রয়েছে" : "Full access to every permission"}
                      </span>
                    ) : (role.permissionKeys ?? []).length === 0 ? (
                      <span className="role-full-access">
                        {isBn ? "কোনো পারমিশন নেই" : "No permissions assigned"}
                      </span>
                    ) : (
                      role.permissionKeys.slice(0, 8).map((key) => (
                        <span className="permission-tag" key={key}>
                          {key}
                        </span>
                      ))
                    )}
                    {!owner && role.permissionKeys.length > 8 ? (
                      <span className="permission-tag">+{role.permissionKeys.length - 8}</span>
                    ) : null}
                  </div>
                  {!owner ? (
                    <div className="role-card-foot">
                      <Button icon="edit" onClick={() => openEdit(role)} variant="secondary">
                        {isBn ? "সম্পাদনা" : "Edit"}
                      </Button>
                      <Button
                        busy={deletingId === role.id}
                        icon="trash"
                        onClick={() => void deleteRole(role)}
                        variant="ghost"
                      >
                        {isBn ? "মুছুন" : "Delete"}
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel settings-panel">
        <div className="settings-panel-head">
          <div>
            <h3>{isBn ? "সদস্য ও রোল নির্ধারণ" : "Members & role assignment"}</h3>
            <p>
              {isBn
                ? "কর্মীর রোল পরিবর্তন করুন। মালিকের রোল পরিবর্তন করা যায় না।"
                : "Assign roles to team members. The owner's role cannot be changed."}
            </p>
          </div>
        </div>
        {loading ? (
          <SkeletonTable columns={3} rows={3} />
        ) : members.length === 0 ? (
          <EmptyState icon="staff" title={isBn ? "কোনো সদস্য নেই" : "No members yet"} />
        ) : (
          <div className="member-role-list">
            {members.map((member) => (
              <MemberRoleRow
                key={member.id}
                member={member}
                onSaved={load}
                roles={assignableRoles}
                shopId={shopId}
              />
            ))}
          </div>
        )}
      </div>

      <Modal
        footer={
          <>
            <Button onClick={() => setModalOpen(false)} type="button" variant="secondary">
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              busy={saving}
              disabled={form.isOwner}
              form="role-form"
              icon="save"
              type="submit"
            >
              {isBn ? "সংরক্ষণ" : "Save"}
            </Button>
          </>
        }
        onClose={() => setModalOpen(false)}
        open={modalOpen}
        size="lg"
        subtitle={
          form.isOwner
            ? isBn
              ? "মালিকের রোল পরিবর্তন করা যায় না।"
              : "The Owner role cannot be modified."
            : isBn
              ? "রোলের নাম লিখুন এবং অনুমতি নির্বাচন করুন।"
              : "Name the role and choose its permissions."
        }
        title={
          form.id
            ? isBn
              ? "রোল সম্পাদনা"
              : "Edit role"
            : isBn
              ? "নতুন রোল"
              : "New role"
        }
      >
        <form className="auth-form" id="role-form" onSubmit={submitRole}>
          <div className="field">
            <label htmlFor="role-name">{isBn ? "রোলের নাম" : "Role name"}</label>
            <input
              autoFocus
              disabled={form.isOwner}
              id="role-name"
              maxLength={40}
              minLength={2}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={isBn ? "যেমন: ক্যাশিয়ার" : "e.g. Cashier"}
              required
              value={form.name}
            />
          </div>
          <div className="permission-picker">
            <div className="permission-picker-head">
              <strong>{isBn ? "পারমিশন" : "Permissions"}</strong>
              <span className="field-help">
                {form.permissionKeys.length} {isBn ? "নির্বাচিত" : "selected"}
              </span>
            </div>
            {permissionGroups.map(([group, groupPermissions]) => {
              const keys = groupPermissions.map((permission) => permission.key);
              const allSelected = keys.every((key) => form.permissionKeys.includes(key));
              return (
                <div className="permission-group" key={group}>
                  <label className="permission-group-head">
                    <input
                      checked={allSelected}
                      disabled={form.isOwner}
                      onChange={() => toggleGroup(groupPermissions)}
                      type="checkbox"
                    />
                    <strong>{group}</strong>
                  </label>
                  <div className="permission-list">
                    {groupPermissions.map((permission) => (
                      <label className="permission-item" key={permission.key}>
                        <input
                          checked={form.permissionKeys.includes(permission.key)}
                          disabled={form.isOwner}
                          onChange={() => togglePermission(permission.key)}
                          type="checkbox"
                        />
                        <span>
                          <code>{permission.key}</code>
                          <small>{permission.description}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
            {permissions.length === 0 && !loading ? (
              <Skeleton height={40} radius={8} />
            ) : null}
          </div>
          {formError ? <InlineNotice kind="error">{formError}</InlineNotice> : null}
        </form>
      </Modal>
    </div>
  );
}

function MemberRoleRow({
  member,
  roles,
  shopId,
  onSaved,
}: {
  member: ShopMember;
  roles: Role[];
  shopId: string;
  onSaved: () => Promise<void>;
}) {
  const { locale } = useLocale();
  const isBn = locale === "bn";
  const [roleId, setRoleId] = useState(member.roleId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isOwner = member.roleName === "Owner";

  useEffect(() => {
    setRoleId(member.roleId);
  }, [member.roleId]);

  async function save() {
    if (roleId === member.roleId) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/shops/${shopId}/members/${member.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId }),
      });
      const result = (await response.json()) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(result.error?.message ?? (isBn ? "রোল পরিবর্তন করা যায়নি।" : "Could not update role."));
        return;
      }
      await onSaved();
    } catch {
      setError(isBn ? "রোল পরিবর্তন করা যায়নি।" : "Could not update role.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="member-role-row">
      <div className="person-cell">
        <span className="user-avatar">{member.name.slice(0, 2).toUpperCase()}</span>
        <div>
          <strong>{member.name}</strong>
          <small>
            {member.email || member.phone || "—"}
          </small>
        </div>
      </div>
      {isOwner ? (
        <Badge tone="primary">{isBn ? "স্টোর মালিক" : "Store owner"}</Badge>
      ) : (
        <div className="member-role-controls">
          <SearchableSelect
            onChange={setRoleId}
            options={roles.map((role) => ({ value: role.id, label: role.name }))}
            value={roleId}
          />
          <Button
            busy={saving}
            disabled={roleId === member.roleId}
            icon="save"
            onClick={() => void save()}
            variant="secondary"
          >
            {isBn ? "সংরক্ষণ" : "Save"}
          </Button>
          {error ? <span className="field-error">{error}</span> : null}
        </div>
      )}
    </div>
  );
}
