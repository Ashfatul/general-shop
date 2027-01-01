import "server-only";

import { domainToASCII } from "node:url";
import {
  ShopReviewStatus,
  ShopServiceStatus,
  StoreDomainState,
  StoreDomainType,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/client";
import {
  defaultStorefrontContent,
  readStorefrontContent,
  type StorefrontDay,
} from "@/server/storefront/profile";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const PUBLIC_WEEKDAYS = [
  { day: 0, key: "sun" },
  { day: 1, key: "mon" },
  { day: 2, key: "tue" },
  { day: 3, key: "wed" },
  { day: 4, key: "thu" },
  { day: 5, key: "fri" },
  { day: 6, key: "sat" },
] as const satisfies readonly { day: number; key: StorefrontDay }[];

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

  const database = getPrismaClient();
  const shop = await database.shop.findFirst({
    where: {
      id: shopId,
      reviewStatus: ShopReviewStatus.APPROVED,
      serviceStatus: ShopServiceStatus.ACTIVE,
      storefront: {
        is: { publishedAt: { not: null } },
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
        select: {
          publishedSnapshot: true,
        },
      },
    },
  });

  if (!shop?.storefront?.publishedSnapshot) {
    return null;
  }

  const defaults = defaultStorefrontContent({
    name: shop.name,
    contactPhone: shop.contactPhone,
    address: shop.locations[0]?.address ?? null,
  });
  const content = readStorefrontContent(
    shop.storefront.publishedSnapshot,
    defaults,
  );

  const products = content.catalogVisible
    ? await database.product.findMany({
        where: {
          shopId,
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
      })
    : [];

  return {
    name: content.displayName,
    story: content.story,
    currency: shop.currency,
    locale: shop.defaultLocale,
    contactPhone: content.contact.phone,
    contactEmail: content.contact.email,
    address: content.contact.address,
    hours: PUBLIC_WEEKDAYS.map(({ day, key }) => {
      const range = content.hours[key];
      return range
        ? { day, closed: false, open: range.open, close: range.close }
        : { day, closed: true, open: "", close: "" };
    }),
    deliveryPolicy: content.policies.delivery,
    returnPolicy: content.policies.returns,
    privacyPolicy: content.policies.privacy,
    socialLinks: content.socialLinks,
    themeToken: content.themeToken,
    catalogVisible: content.catalogVisible,
    products: products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        sellingPriceMinor: variant.sellingPriceMinor.toString(),
      })),
    })),
  };
}
