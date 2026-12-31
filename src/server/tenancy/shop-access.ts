import "server-only";

import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export class ShopAuthenticationRequiredError extends Error {
  constructor() {
    super("A verified, active session is required.");
    this.name = "ShopAuthenticationRequiredError";
  }
}

export class ShopAccessDeniedError extends Error {
  constructor() {
    super("The requested shop is not available to this account.");
    this.name = "ShopAccessDeniedError";
  }
}

export async function requireShopPermission(
  shopId: string,
  permissionKey: string,
) {
  const session = await getCurrentSession();
  if (!session) {
    throw new ShopAuthenticationRequiredError();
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
