import "server-only";

import { domainToASCII } from "node:url";
import {
  ShopReviewStatus,
  ShopServiceStatus,
  StoreDomainState,
  StoreDomainType,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/client";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function getPlatformDomain() {
  const configured = process.env.PLATFORM_DOMAIN?.trim() || "localhost";
  const hostname = normalizeHostname(configured);
  if (!hostname) {
    throw new Error("PLATFORM_DOMAIN must be a valid hostname.");
  }
  return hostname;
}

export function normalizeHostname(value: string) {
  const authority = value.trim().toLowerCase();
  if (
    !authority ||
    authority.length > 255 ||
    /[\s,/@?#\\]/.test(authority)
  ) {
    return null;
  }

  let hostname: string;
  try {
    hostname = new URL(`http://${authority}`).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }

  const ascii = domainToASCII(hostname);
  return ascii && ascii.length <= 253 ? ascii.toLowerCase() : null;
}

async function findShopIdForHost(hostHeader: string) {
  const hostname = normalizeHostname(hostHeader);
  if (!hostname) {
    return null;
  }

  const platformDomain = getPlatformDomain();
  if (hostname.endsWith(`.${platformDomain}`)) {
    const slug = hostname.slice(0, -(platformDomain.length + 1));
    if (!slug || slug.includes(".") || !SLUG_PATTERN.test(slug)) {
      return null;
    }

    const shop = await getPrismaClient().shop.findUnique({
      where: { slug },
      select: { id: true },
    });
    return shop?.id ?? null;
  }

  if (hostname === platformDomain || hostname === `www.${platformDomain}`) {
    return null;
  }

  const domain = await getPrismaClient().storeDomain.findUnique({
    where: { hostname },
    select: { shopId: true, type: true, state: true, tlsReadyAt: true },
  });
  if (
    domain?.type !== StoreDomainType.CUSTOM ||
    domain.state !== StoreDomainState.ACTIVE ||
    !domain.tlsReadyAt
  ) {
    return null;
  }

  return domain.shopId;
}

export async function getPublishedStorefront(hostHeader: string) {
  const shopId = await findShopIdForHost(hostHeader);
  if (!shopId) {
    return null;
  }

  const shop = await getPrismaClient().shop.findFirst({
    where: {
      id: shopId,
      reviewStatus: ShopReviewStatus.APPROVED,
      serviceStatus: ShopServiceStatus.ACTIVE,
      storefront: {
        is: { publishedAt: { not: null }, catalogVisible: true },
      },
    },
    select: {
      name: true,
      currency: true,
      defaultLocale: true,
      contactPhone: true,
      locations: {
        where: { isDefault: true, isActive: true },
        take: 1,
        select: { address: true },
      },
      storefront: {
        select: { displayName: true, story: true },
      },
      products: {
        where: {
          isActive: true,
          archivedAt: null,
          variants: { some: { isActive: true } },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: 100,
        select: {
          id: true,
          name: true,
          nameBn: true,
          description: true,
          category: { select: { name: true } },
          variants: {
            where: { isActive: true },
            orderBy: [{ isDefault: "desc" }, { label: "asc" }],
            select: {
              id: true,
              label: true,
              unit: true,
              sellingPriceMinor: true,
            },
          },
        },
      },
    },
  });

  if (!shop?.storefront) {
    return null;
  }

  return {
    name: shop.storefront.displayName,
    story: shop.storefront.story,
    currency: shop.currency,
    locale: shop.defaultLocale,
    contactPhone: shop.contactPhone,
    address: shop.locations[0]?.address ?? null,
    products: shop.products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        sellingPriceMinor: variant.sellingPriceMinor.toString(),
      })),
    })),
  };
}
