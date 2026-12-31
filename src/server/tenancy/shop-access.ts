import "server-only";

import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";

export class ShopAccessDeniedError extends Error {
  constructor() {
    super("The requested shop is not available to this account.");
    this.name = "ShopAccessDeniedError";
  }
}

export async function requireShopPermission(
  userId: string,
  shopId: string,
  permissionKey: string,
) {
  const membership = await prisma.membership.findUnique({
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
