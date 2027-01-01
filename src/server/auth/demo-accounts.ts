import "server-only";

import {
  MembershipStatus,
  PlatformRole,
  UserStatus,
} from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import { appName } from "@/config/app";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { issueSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { createDefaultShopRoles } from "@/server/tenancy/default-shop-roles";

export const demoRoles = [
  "super_admin",
  "shop_owner",
  "customer",
  "staff",
] as const;

export type DemoRole = (typeof demoRoles)[number];

export function isDemoRole(value: unknown): value is DemoRole {
  return typeof value === "string" && demoRoles.some((role) => role === value);
}

const DEMO_SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;
const DEMO_SHOP_SLUG = "demo-shop";
const demoEmails: Record<DemoRole, string> = {
  super_admin: "demo+super-admin@demo.invalid",
  shop_owner: "demo+shop-owner@demo.invalid",
  customer: "demo+customer@demo.invalid",
  staff: "demo+staff@demo.invalid",
};

type DemoAccountConfig = {
  phone: string;
};

export class DemoAccountUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DemoAccountUnavailableError";
  }
}

export function isDemoModeEnabled() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.DEMO_MODE?.trim().toLowerCase() === "true"
  );
}

function readAccountConfig(role: DemoRole): DemoAccountConfig | null {
  const prefix = `DEMO_${role.toUpperCase()}`;
  const phone = normalizeBangladeshMobile(process.env[`${prefix}_PHONE`]);

  if (!phone) {
    return null;
  }

  return { phone };
}

function getConfiguredAccounts() {
  const configured = demoRoles.flatMap((role) => {
    const account = readAccountConfig(role);
    return account ? [{ role, account }] : [];
  });
  const phones = configured.map(({ account }) => account.phone);

  if (new Set(phones).size !== phones.length) {
    return [];
  }

  return configured;
}

export function getAvailableDemoRoles(): DemoRole[] {
  if (!isDemoModeEnabled()) {
    return [];
  }

  const available = getConfiguredAccounts().map(({ role }) => role);
  if (!available.includes("shop_owner")) {
    return available.filter((role) => role !== "staff");
  }
  return available;
}

async function ensureDemoUser(
  transaction: Prisma.TransactionClient,
  role: DemoRole,
  account: DemoAccountConfig,
) {
  let user = await transaction.user.findUnique({
    where: { phone: account.phone },
    select: {
      id: true,
      email: true,
      memberships: { select: { id: true }, take: 1 },
      platformRoleGrants: { select: { id: true }, take: 1 },
    },
  });

  if (user && user.email !== demoEmails[role]) {
    const isUnclaimedLegacyOwner =
      role === "shop_owner" &&
      user.email === null &&
      user.memberships.length === 0 &&
      user.platformRoleGrants.length === 0;
    if (!isUnclaimedLegacyOwner) {
      throw new DemoAccountUnavailableError(
        "A demo phone number is already assigned to a non-demo account.",
      );
    }
    user = await transaction.user.update({
      where: { id: user.id },
      data: { email: demoEmails[role] },
      select: {
        id: true,
        email: true,
        memberships: { select: { id: true }, take: 1 },
        platformRoleGrants: { select: { id: true }, take: 1 },
      },
    });
  }

  if (!user) {
    return transaction.user.create({
      data: {
        phone: account.phone,
        email: demoEmails[role],
        status: UserStatus.ACTIVE,
        phoneVerifiedAt: new Date(),
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });
  }

  await transaction.user.update({
    where: { id: user.id },
    data: {
      status: UserStatus.ACTIVE,
      phoneVerifiedAt: new Date(),
      emailVerifiedAt: new Date(),
    },
  });

  await transaction.credential.updateMany({
    where: { userId: user.id },
    data: { disabledAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
  });

  return { id: user.id };
}

async function ensureDemoShop(
  transaction: Prisma.TransactionClient,
  ownerId: string,
  staffId?: string,
) {
  let shop = await transaction.shop.findUnique({
    where: { slug: DEMO_SHOP_SLUG },
    select: { id: true, createdById: true },
  });

  if (shop && shop.createdById !== ownerId) {
    throw new DemoAccountUnavailableError(
      "The configured demo shop slug belongs to a different account.",
    );
  }

  if (!shop) {
    shop = await transaction.shop.create({
      data: {
        createdById: ownerId,
        name: process.env.DEMO_SHOP_NAME?.trim() || `${appName} Demo Store`,
        slug: DEMO_SHOP_SLUG,
        defaultLocale: "en",
      },
      select: { id: true, createdById: true },
    });
    const ownerRoleId = await createDefaultShopRoles(transaction, shop.id);
    const cashierRole = await transaction.role.findUnique({
      where: { shopId_name: { shopId: shop.id, name: "Cashier" } },
      select: { id: true },
    });

    if (!cashierRole) {
      throw new Error("The default cashier role was not created for the demo shop.");
    }

    await transaction.location.create({
      data: { shopId: shop.id, name: "Main location", isDefault: true },
    });
    await transaction.membership.create({
      data: {
        shopId: shop.id,
        userId: ownerId,
        roleId: ownerRoleId,
        status: MembershipStatus.ACTIVE,
        acceptedAt: new Date(),
      },
    });
    if (staffId) {
      await transaction.membership.create({
        data: {
          shopId: shop.id,
          userId: staffId,
          roleId: cashierRole.id,
          status: MembershipStatus.ACTIVE,
          acceptedAt: new Date(),
        },
      });
    }
    return;
  }

  const ownerRole = await transaction.role.findUnique({
    where: { shopId_name: { shopId: shop.id, name: "Owner" } },
    select: { id: true },
  });
  const cashierRole = await transaction.role.findUnique({
    where: { shopId_name: { shopId: shop.id, name: "Cashier" } },
    select: { id: true },
  });

  if (!ownerRole || (staffId && !cashierRole)) {
    throw new DemoAccountUnavailableError(
      "The demo shop is missing its required role configuration.",
    );
  }

  await transaction.membership.upsert({
    where: { shopId_userId: { shopId: shop.id, userId: ownerId } },
    create: {
      shopId: shop.id,
      userId: ownerId,
      roleId: ownerRole.id,
      status: MembershipStatus.ACTIVE,
      acceptedAt: new Date(),
    },
    update: {
      roleId: ownerRole.id,
      status: MembershipStatus.ACTIVE,
      acceptedAt: new Date(),
    },
  });

  if (staffId && cashierRole) {
    await transaction.membership.upsert({
      where: { shopId_userId: { shopId: shop.id, userId: staffId } },
      create: {
        shopId: shop.id,
        userId: staffId,
        roleId: cashierRole.id,
        status: MembershipStatus.ACTIVE,
        acceptedAt: new Date(),
      },
      update: {
        roleId: cashierRole.id,
        status: MembershipStatus.ACTIVE,
        acceptedAt: new Date(),
      },
    });
  }
}

export async function createDemoSession(role: DemoRole) {
  if (!isDemoModeEnabled()) {
    throw new DemoAccountUnavailableError("Demo mode is disabled.");
  }

  const configured = getConfiguredAccounts();
  const account = configured.find((entry) => entry.role === role)?.account;
  if (!account) {
    throw new DemoAccountUnavailableError(
      "The selected demo account is not configured or demo phones are duplicated.",
    );
  }

  const ownerAccount = configured.find(
    (entry) => entry.role === "shop_owner",
  )?.account;
  if ((role === "shop_owner" || role === "staff") && !ownerAccount) {
    throw new DemoAccountUnavailableError(
      "A demo shop-owner account must be configured for shop demos.",
    );
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEMO_SESSION_LIFETIME_MS);
  const token = await getPrismaClient().$transaction(async (transaction) => {
    const user = await ensureDemoUser(transaction, role, account);

    if (role === "super_admin") {
      const activeGrant = await transaction.platformRoleGrant.findFirst({
        where: {
          userId: user.id,
          role: PlatformRole.SUPER_ADMIN,
          revokedAt: null,
        },
        select: { id: true },
      });

      if (!activeGrant) {
        await transaction.platformRoleGrant.create({
          data: {
            userId: user.id,
            role: PlatformRole.SUPER_ADMIN,
            grantedById: user.id,
            reason: "Non-production demo account bootstrap.",
          },
        });
      }
    } else if (role === "shop_owner" || role === "staff") {
      const owner =
        role === "shop_owner"
          ? user
          : await ensureDemoUser(transaction, "shop_owner", ownerAccount!);
      await ensureDemoShop(
        transaction,
        owner.id,
        role === "staff" ? user.id : undefined,
      );
    }

    return issueSession(user.id, expiresAt, transaction);
  });

  return { token, expiresAt };
}
