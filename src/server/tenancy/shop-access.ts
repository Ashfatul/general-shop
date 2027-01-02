import "server-only";

import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export class ShopAuthenticationRequiredError extends Error {
  constructor() {
    super("A verified, active session is required.");
    this.name = "ShopAuthenticationRequiredError";
  }
}

export class ShopMfaRequiredError extends Error {
  constructor() {
    super("A two-factor verified session is required.");
    this.name = "ShopMfaRequiredError";
  }
}

export class ShopAccessDeniedError extends Error {
  constructor() {
    super("The requested shop is not available to this account.");
    this.name = "ShopAccessDeniedError";
  }
}

export async function getShopOwnerAuthority(
  transaction: Prisma.TransactionClient,
  shopId: string,
  userId: string,
) {
  const membership = await transaction.membership.findUnique({
    where: { shopId_userId: { shopId, userId } },
    select: {
      status: true,
      user: { select: { status: true } },
      shop: { select: { createdById: true } },
      role: {
        select: {
          id: true,
          name: true,
          isSystem: true,
          permissions: { select: { permissionKey: true } },
        },
      },
    },
  });

  if (
    !membership ||
    membership.status !== MembershipStatus.ACTIVE ||
    membership.user.status !== UserStatus.ACTIVE ||
    membership.shop.createdById !== userId ||
    membership.role.name !== "Owner" ||
    !membership.role.isSystem
  ) {
    return null;
  }

  const permissionKeys = membership.role.permissions.map(
    ({ permissionKey }) => permissionKey,
  );
  if (!permissionKeys.includes("staff.manage")) {
    return null;
  }

  return {
    shopId,
    userId,
    ownerRoleId: membership.role.id,
    permissionKeys,
  };
}

export async function requireShopPermission(
  shopId: string,
  permissionKey: string,
) {
  const session = await getCurrentSession();
  if (!session) {
    throw new ShopAuthenticationRequiredError();
  }
  if (sessionRequiresMfa(session)) {
    throw new ShopMfaRequiredError();
  }

  const userId = session.user.id;
  const membership = await getPrismaClient().membership.findUnique({
    where: {
      shopId_userId: { shopId, userId },
    },
    select: {
      status: true,
      shopId: true,
      user: { select: { status: true } },
      role: {
        select: {
          permissions: {
            select: { permissionKey: true },
          },
        },
      },
    },
  });

  if (
    !membership ||
    membership.status !== MembershipStatus.ACTIVE ||
    membership.user.status !== UserStatus.ACTIVE ||
    !membership.role.permissions.some(
      (permission) => permission.permissionKey === permissionKey,
    )
  ) {
    throw new ShopAccessDeniedError();
  }

  return {
    shopId: membership.shopId,
    userId,
    permissionKey,
  };
}
