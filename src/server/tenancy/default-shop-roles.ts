import "server-only";

import type { Prisma } from "@/generated/prisma/client";

const permissionDescriptions = {
  "catalog.read": "View the shop catalog.",
  "catalog.write": "Create and update products and categories.",
  "sales.read": "View sales and receipts.",
  "sales.create": "Create sales.",
  "sales.discount.override": "Apply discounts above the cashier limit.",
  "sales.void": "Void completed sales.",
  "sales.return": "Process sale returns.",
  "payments.verify": "Verify or reject payment records.",
  "inventory.read": "View stock and inventory movements.",
  "inventory.receive": "Receive stock.",
  "inventory.adjust": "Adjust stock with a recorded reason.",
  "inventory.count": "Perform inventory counts.",
  "customers.read": "View customer records.",
  "customers.write": "Create and update customer records.",
  "orders.read": "View online orders.",
  "orders.manage": "Accept, reject, and update online orders.",
  "reports.read": "View shop reports.",
  "data.export": "Export shop data.",
  "staff.manage": "Manage shop memberships and roles.",
  "settings.manage": "Manage shop settings and storefront.",
} as const;

type PermissionKey = keyof typeof permissionDescriptions;

const roleTemplates = [
  {
    name: "Owner",
    permissions: Object.keys(permissionDescriptions) as PermissionKey[],
  },
  {
    name: "Manager",
    permissions: [
      "catalog.read",
      "catalog.write",
      "sales.read",
      "sales.create",
      "sales.discount.override",
      "sales.void",
      "sales.return",
      "payments.verify",
      "inventory.read",
      "inventory.receive",
      "inventory.adjust",
      "inventory.count",
      "customers.read",
      "customers.write",
      "orders.read",
      "orders.manage",
      "reports.read",
      "data.export",
    ] satisfies PermissionKey[],
  },
  {
    name: "Cashier",
    permissions: [
      "catalog.read",
      "sales.read",
      "sales.create",
      "customers.read",
      "orders.read",
    ] satisfies PermissionKey[],
  },
  {
    name: "Stock clerk",
    permissions: [
      "catalog.read",
      "inventory.read",
      "inventory.receive",
      "inventory.adjust",
      "inventory.count",
    ] satisfies PermissionKey[],
  },
] as const;

export async function createDefaultShopRoles(
  transaction: Prisma.TransactionClient,
  shopId: string,
) {
  await transaction.permission.createMany({
    data: Object.entries(permissionDescriptions).map(([key, description]) => ({
      key,
      description,
    })),
    skipDuplicates: true,
  });

  await transaction.role.createMany({
    data: roleTemplates.map(({ name }) => ({
      shopId,
      name,
      isSystem: true,
    })),
  });

  const roles = await transaction.role.findMany({
    where: { shopId, name: { in: roleTemplates.map(({ name }) => name) } },
    select: { id: true, name: true },
  });
  const roleIds = new Map(roles.map(({ id, name }) => [name, id]));
  const catalogPermissions = await transaction.permission.findMany({
    select: { key: true },
  });

  const rolePermissions = roleTemplates.flatMap(({ name, permissions }) => {
    const roleId = roleIds.get(name);
    if (!roleId) {
      throw new Error(`Default shop role "${name}" was not created.`);
    }

    const assignedPermissions =
      name === "Owner"
        ? catalogPermissions.map(({ key }) => key)
        : permissions;

    return assignedPermissions.map((permissionKey) => ({ roleId, permissionKey }));
  });

  await transaction.rolePermission.createMany({ data: rolePermissions });

  const ownerRoleId = roleIds.get("Owner");
  if (!ownerRoleId) {
    throw new Error("The default owner role was not created.");
  }

  return ownerRoleId;
}
