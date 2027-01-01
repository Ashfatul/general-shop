import "server-only";

import {
  ShopReviewStatus,
  ShopServiceStatus,
  type PrismaClient,
  type Prisma,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/client";
import { getPlatformDomain } from "@/server/storefront/host";
import {
  defaultStorefrontContent,
  readStorefrontContent,
  type StorefrontContent,
} from "@/server/storefront/profile";

type Database = PrismaClient | Prisma.TransactionClient;

export type StorefrontProfileView = StorefrontContent & {
  draftVersion: number;
  publishedAt: string | null;
  publishedVersion: number | null;
  isPublished: boolean;
  hasUnpublishedChanges: boolean;
};

export type StorefrontShopView = {
  id: string;
  name: string;
  slug: string;
  reviewStatus: ShopReviewStatus;
  serviceStatus: ShopServiceStatus;
  platformHostname: string;
  canPublish: boolean;
  publishBlockReason: "REVIEW_NOT_APPROVED" | "SERVICE_NOT_ACTIVE" | null;
};

export type StorefrontState = {
  shop: StorefrontShopView;
  profile: StorefrontProfileView;
};

export async function loadStorefrontState(
  shopId: string,
  database: Database = getPrismaClient(),
): Promise<StorefrontState | null> {
  const shop = await database.shop.findUnique({
    where: { id: shopId },
    select: {
      id: true,
      name: true,
      slug: true,
      reviewStatus: true,
      serviceStatus: true,
      contactPhone: true,
      locations: {
        where: { isDefault: true, isActive: true },
        take: 1,
        select: { address: true },
      },
      storefront: {
        select: {
          displayName: true,
          story: true,
          contact: true,
          hours: true,
          policies: true,
          socialLinks: true,
          themeToken: true,
          catalogVisible: true,
          draftVersion: true,
          publishedAt: true,
          publishedVersion: true,
          publishedSnapshot: true,
        },
      },
    },
  });

  if (!shop) {
    return null;
  }

  const defaults = defaultStorefrontContent({
    name: shop.name,
    contactPhone: shop.contactPhone,
    address: shop.locations[0]?.address ?? null,
  });
  const storefront = shop.storefront;
  const content = storefront
    ? readStorefrontContent(storefront, defaults)
    : defaults;
  const draftVersion = storefront?.draftVersion ?? 0;
  const publishedVersion = storefront?.publishedVersion ?? null;
  const isPublished = Boolean(storefront?.publishedAt);
  const canPublish =
    shop.reviewStatus === ShopReviewStatus.APPROVED &&
    shop.serviceStatus === ShopServiceStatus.ACTIVE;
  const publishBlockReason =
    shop.reviewStatus !== ShopReviewStatus.APPROVED
      ? ("REVIEW_NOT_APPROVED" as const)
      : shop.serviceStatus !== ShopServiceStatus.ACTIVE
        ? ("SERVICE_NOT_ACTIVE" as const)
        : null;

  return {
    shop: {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      reviewStatus: shop.reviewStatus,
      serviceStatus: shop.serviceStatus,
      platformHostname: `${shop.slug}.${getPlatformDomain()}`,
      canPublish,
      publishBlockReason,
    },
    profile: {
      ...content,
      draftVersion,
      publishedAt: storefront?.publishedAt?.toISOString() ?? null,
      publishedVersion,
      isPublished,
      hasUnpublishedChanges:
        isPublished &&
        (storefront?.publishedSnapshot === null ||
          storefront?.publishedVersion !== storefront?.draftVersion),
    },
  };
}
